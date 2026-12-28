
import {
  AfterViewInit,
  Component,
  ElementRef,
  Inject,
  OnDestroy,
  PLATFORM_ID,
  ViewChild
} from '@angular/core';

import { isPlatformBrowser } from '@angular/common';
import type * as THREE_TYPES from 'three';

@Component({
  selector: 'app-three-scene',
  standalone: false,
  templateUrl: './three-scene.html',
  styleUrl: './three-scene.css'
})
export class ThreeScene implements AfterViewInit, OnDestroy {

  @ViewChild('canvasContainer')
  private canvasContainer!: ElementRef<HTMLDivElement>;

  // ==========================================
  // CORE
  // ==========================================

  private renderer?: THREE_TYPES.WebGLRenderer;
  private scene?: THREE_TYPES.Scene;
  private camera?: THREE_TYPES.PerspectiveCamera;
  private cameraTarget?: THREE_TYPES.Vector3;

  private mainObject?: THREE_TYPES.Object3D;
  private portraitGroup?: THREE_TYPES.Group;

  private destroyed = false;
  private animationId = 0;
  private lastFrameTime = 0;
  private backgroundTime = 0;
  private scrollProgress = 0;

  private scrollCleanup?: () => void;

  private disposables: Array<{
    dispose: () => void;
  }> = [];

  // ==========================================
  // PORTRAIT
  // ==========================================

  private heroVisual?: HTMLElement;
  private portraitElement?: HTMLElement;
  private originalPortraitOpacity = '';

  private voxelMesh?: THREE_TYPES.InstancedMesh;

  private voxelBasePositions?: Float32Array;
  private voxelCurrentPositions?: Float32Array;
  private voxelDepthScales?: Float32Array;
  private voxelGridIndex?: Int32Array;

  private voxelColumns = 0;
  private voxelRows = 0;
  private voxelCount = 0;

  private voxelWidth = 0;
  private voxelHeight = 0;
  private voxelXYScale = 0;

  // ==========================================
  // POINTER INTERACTION
  // ==========================================

  private raycaster?: THREE_TYPES.Raycaster;
  private pointerNdc?: THREE_TYPES.Vector2;

  private interactionPlane?: THREE_TYPES.Plane;
  private intersectionPoint?: THREE_TYPES.Vector3;
  private pointerLocalPoint?: THREE_TYPES.Vector3;

  private interactionOrigin?: THREE_TYPES.Vector3;
  private interactionNormal?: THREE_TYPES.Vector3;
  private interactionDummy?: THREE_TYPES.Object3D;

  private pointerActive = false;
  private pointerLocalX = 0;
  private pointerLocalY = 0;

  private interactionDirty = false;

  private activeVoxelIndices = new Set<number>();

  private readonly pointerRadius = 0.48;
  private readonly pointerStrength = 0.42;
  private readonly pointerDepth = 0.22;

  // ==========================================
  // ENVIRONMENTS
  // ==========================================

  private galleryScreens: Array<{
    group: THREE_TYPES.Group;
    baseY: number;
    phase: number;
  }> = [];

  private conveyorBoxes: THREE_TYPES.Mesh[] = [];
  private robotArms: THREE_TYPES.Group[] = [];

  private backgroundParticles?: THREE_TYPES.Points;

  private particlePositions?: Float32Array;
  private particleBasePositions?: Float32Array;
  private particlePhases?: Float32Array;
  private particleSpeeds?: Float32Array;

  constructor(
    @Inject(PLATFORM_ID)
    private platformId: object
  ) {}

  // ==========================================
  // INITIALIZATION
  // ==========================================

  async ngAfterViewInit(): Promise<void> {

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    try {

      const [
        THREE,
        gsapModule,
        scrollModule
      ] = await Promise.all([
        import('three'),
        import('gsap'),
        import('gsap/ScrollTrigger')
      ]);

      if (
        this.destroyed ||
        !this.canvasContainer?.nativeElement
      ) {
        return;
      }

      const gsap = gsapModule.gsap;
      const ScrollTrigger = scrollModule.ScrollTrigger;

      gsap.registerPlugin(ScrollTrigger);

      // Find Hero.

      this.heroVisual =
        document.querySelector('.hero-visual') ?? undefined;

      // Scene.

      this.scene = new THREE.Scene();

      // Camera.

      this.camera = new THREE.PerspectiveCamera(
        42,
        window.innerWidth / window.innerHeight,
        0.1,
        180
      );

      this.camera.position.set(0, 0.2, 9);

      this.cameraTarget = new THREE.Vector3(
        0.55,
        0,
        0
      );

      // Renderer.

      this.renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });

      this.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, 1.35)
      );

      this.renderer.outputColorSpace =
        THREE.SRGBColorSpace;

      this.renderer.setClearColor(0x000000, 0);

      this.canvasContainer.nativeElement.appendChild(
        this.renderer.domElement
      );

      // Lighting.

      const ambient = new THREE.AmbientLight(
        0xffffff,
        1.8
      );

      this.scene.add(ambient);

      const mainLight = new THREE.DirectionalLight(
        0xffffff,
        2.1
      );

      mainLight.position.set(3, 5, 8);

      this.scene.add(mainLight);

      const greenLight = new THREE.PointLight(
        0x24db91,
        8,
        22
      );

      greenLight.position.set(-3, 2, 2);

      this.scene.add(greenLight);

      const blueLight = new THREE.PointLight(
        0x2878ba,
        5,
        25
      );

      blueLight.position.set(0, 2, -58);

      this.scene.add(blueLight);

      // Build environments.

      this.createWorldGrids(THREE);
      this.createHeroDecorations(THREE);
      this.createProjectGallery(THREE);
      this.createFactoryWorld(THREE);
      this.createCityWorld(THREE);
      this.createContactWorld(THREE);
      this.createWorldParticles(THREE);

      // Portrait.

      const portraitImage =
        await this.waitForPortraitImage();

      if (this.destroyed) {
        return;
      }

      if (portraitImage) {

        const success =
          await this.createVoxelPortrait(
            THREE,
            portraitImage
          );

        if (success) {
          this.setupVoxelInteraction(THREE);
        } else {
          this.createFallbackObject(THREE);
        }

      } else {

        this.createFallbackObject(THREE);

        console.warn(
          'Portrait unavailable. Geometric fallback created.'
        );

      }

      if (this.destroyed) {
        return;
      }

      // Resize.

      this.resize();

      window.addEventListener(
        'resize',
        this.resize
      );

      // Camera journey.

      const scrollContext = gsap.context(() => {

        if (!this.camera || !this.cameraTarget) {
          return;
        }

        const stages = [

          {
            camera: { x: 0, y: 0.2, z: 9 },
            target: { x: 0.55, y: 0, z: 0 }
          },

          {
            camera: { x: -3.8, y: 0.2, z: -11 },
            target: { x: -3.8, y: 0, z: -20 }
          },

          {
            camera: { x: 0, y: 0.2, z: -11 },
            target: { x: 0, y: 0, z: -20 }
          },

          {
            camera: { x: 3.8, y: 0.2, z: -11 },
            target: { x: 3.8, y: 0, z: -20 }
          },

          {
            camera: { x: 0, y: 0.4, z: -31 },
            target: { x: 0, y: -0.3, z: -40 }
          },

          {
            camera: { x: 0, y: 0.4, z: -51 },
            target: { x: 0, y: 0, z: -60 }
          },

          {
            camera: { x: 0, y: 0.1, z: -71 },
            target: { x: 0, y: 0.2, z: -80 }
          }

        ];

        const timeline = gsap.timeline({

          scrollTrigger: {
            trigger: document.documentElement,
            start: 'top top',
            end: () =>
              '+=' + Math.max(
                1,
                ScrollTrigger.maxScroll(window)
              ),
            scrub: 1.2,
            invalidateOnRefresh: true,
            onUpdate: (self) => {

              this.scrollProgress = self.progress;

              if (self.progress > 0.13) {
                this.deactivatePointer();
              }

            }
          }

        });

        for (let i = 1; i < stages.length; i++) {

          const position = i - 1;

          timeline.to(
            this.camera!.position,
            {
              ...stages[i].camera,
              duration: 1,
              ease: 'none'
            },
            position
          );

          timeline.to(
            this.cameraTarget!,
            {
              ...stages[i].target,
              duration: 1,
              ease: 'none'
            },
            position
          );

        }

        if (this.portraitGroup) {

          timeline.to(
            this.portraitGroup.position,
            {
              x: 4.3,
              y: 0.15,
              z: -2,
              duration: 1,
              ease: 'none'
            },
            0
          );

          timeline.to(
            this.portraitGroup.scale,
            {
              x: 0.82,
              y: 0.82,
              z: 0.82,
              duration: 1,
              ease: 'none'
            },
            0
          );

        }

      });

      this.scrollCleanup = () => {
        scrollContext.revert();
      };

      ScrollTrigger.refresh();

      // Start animation.

      this.animate();

      console.log('Cinematic 3D World initialized.');
      console.log('Voxel Portrait initialized.');
      console.log('Project Gallery initialized.');
      console.log('Factory World initialized.');
      console.log('Digital City initialized.');
      console.log('Contact Portal initialized.');
      console.log('GSAP Camera Journey initialized.');

    } catch (error) {

      console.error(
        '3D World initialization failed:',
        error
      );

    }

  }

  // ==========================================
  // WORLD GRIDS
  // ==========================================

  private createWorldGrids(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const stages = [
      0,
      -20,
      -40,
      -60,
      -80
    ];

    for (const z of stages) {

      const grid = new THREE.GridHelper(
        18,
        48,
        0x159568,
        0x235c49
      );

      grid.position.set(
        0,
        -2.7,
        z
      );

      const materials = Array.isArray(grid.material)
        ? grid.material
        : [grid.material];

      materials.forEach(material => {

        material.transparent = true;
        material.opacity = 0.13;
        material.depthWrite = false;

      });

      this.scene.add(grid);

      this.disposables.push(
        grid.geometry,
        ...materials
      );

    }

  }

  // ==========================================
  // HERO DECORATIONS
  // ==========================================

  private createHeroDecorations(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const positions = [
      [-2.9, 1.8, -0.8],
      [-3.5, -1.4, -1],
      [4.3, 1.6, -1.2],
      [4.1, -1.7, -0.8],
      [-1.8, 2.6, -1.5],
      [3.1, 2.5, -1.7]
    ];

    positions.forEach((position, index) => {

      const geometry = new THREE.OctahedronGeometry(
        0.09 + (index % 3) * 0.035,
        0
      );

      const material = new THREE.MeshStandardMaterial({

        color: 0x32d99a,
        emissive: 0x0b6945,
        emissiveIntensity: 1.2,
        metalness: 0.65,
        roughness: 0.25

      });

      const mesh = new THREE.Mesh(
        geometry,
        material
      );

      mesh.position.set(
        position[0],
        position[1],
        position[2]
      );

      this.scene!.add(mesh);

      this.disposables.push(
        geometry,
        material
      );

    });

  }

  // ==========================================
  // PROJECT GALLERY
  // ==========================================

  private createProjectGallery(
    THREE: typeof import('three')
  ): void {

    const projects = [

      {
        title: 'MY PORTFOLIO',
        subtitle: 'Digital Experience',
        accent: '#40D99A',
        type: 'portfolio'
      },

      {
        title: 'COFFEE SHOP',
        subtitle: 'Modern Web Application',
        accent: '#D8A56D',
        type: 'coffee'
      },

      {
        title: 'ABU EL FADL',
        subtitle: 'Customer Growth System',
        accent: '#42DFA0',
        type: 'management'
      }

    ];

    const positions = [
      { x: -3.8, rotation: 0.24 },
      { x: 0, rotation: 0 },
      { x: 3.8, rotation: -0.24 }
    ];

    projects.forEach((project, index) => {

      const group = new THREE.Group();

      const width = 4.3;
      const height = 2.65;

      const frameGeometry = new THREE.BoxGeometry(
        width + 0.16,
        height + 0.16,
        0.18
      );

      const frameMaterial = new THREE.MeshStandardMaterial({

        color: 0x101b17,
        metalness: 0.88,
        roughness: 0.23

      });

      const frame = new THREE.Mesh(
        frameGeometry,
        frameMaterial
      );

      frame.position.z = -0.10;

      group.add(frame);

      const texture = this.createProjectTexture(
        THREE,
        project
      );

      const screenGeometry = new THREE.PlaneGeometry(
        width,
        height,
        32,
        12
      );

      // Correct attribute access.

      const screenPositions =
        screenGeometry.getAttribute('position');

      for (
        let i = 0;
        i < screenPositions.count;
        i++
      ) {

        const x = screenPositions.getX(i);

        const curve =
          -0.19 * Math.pow(x / (width / 2), 2);

        screenPositions.setZ(i, curve);

      }

      screenPositions.needsUpdate = true;

      screenGeometry.computeVertexNormals();

      const screenMaterial = new THREE.MeshBasicMaterial({

        map: texture,
        side: THREE.DoubleSide,
        toneMapped: false

      });

      const screen = new THREE.Mesh(
        screenGeometry,
        screenMaterial
      );

      screen.position.z = 0.01;

      group.add(screen);

      const edgeGeometry = new THREE.EdgesGeometry(
        frameGeometry
      );

      const edgeMaterial = new THREE.LineBasicMaterial({

        color: 0x42d99a,
        transparent: true,
        opacity: 0.48

      });

      const edges = new THREE.LineSegments(
        edgeGeometry,
        edgeMaterial
      );

      edges.position.copy(frame.position);

      group.add(edges);

      group.position.set(
        positions[index].x,
        0,
        -20
      );

      group.rotation.y =
        positions[index].rotation;

      this.scene!.add(group);

      this.galleryScreens.push({

        group,
        baseY: 0,
        phase: index * 1.9

      });

      this.disposables.push(
        frameGeometry,
        frameMaterial,
        texture,
        screenGeometry,
        screenMaterial,
        edgeGeometry,
        edgeMaterial
      );

    });

  }

  // ==========================================
  // PROJECT TEXTURES
  // ==========================================

  private createProjectTexture(
    THREE: typeof import('three'),
    project: {
      title: string;
      subtitle: string;
      accent: string;
      type: string;
    }
  ): THREE_TYPES.CanvasTexture {

    const canvas = document.createElement('canvas');

    canvas.width = 1024;
    canvas.height = 640;

    const context = canvas.getContext('2d')!;

    context.fillStyle = '#09130F';
    context.fillRect(0, 0, 1024, 640);

    context.fillStyle = '#101D17';
    context.fillRect(0, 0, 1024, 64);

    context.fillStyle = project.accent;

    context.beginPath();
    context.arc(35, 32, 9, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = '#E7F5EC';
    context.font = 'bold 19px Arial';

    context.fillText(
      'ABDALLAH / DIGITAL STUDIO',
      62,
      39
    );

    context.fillStyle = '#101A15';
    context.fillRect(0, 64, 155, 576);

    for (let i = 0; i < 6; i++) {

      context.fillStyle =
        i === 0 ? project.accent : '#405047';

      context.fillRect(
        24,
        110 + i * 55,
        i === 0 ? 95 : 72,
        8
      );

    }

    context.fillStyle = '#F1F7F2';
    context.font = 'bold 48px Arial';

    context.fillText(
      project.title,
      205,
      175
    );

    context.fillStyle = '#9AADA2';
    context.font = '21px Arial';

    context.fillText(
      project.subtitle,
      207,
      215
    );

    context.fillStyle = '#14251D';

    context.fillRect(
      205,
      260,
      770,
      310
    );

    context.strokeStyle = project.accent;
    context.lineWidth = 2;

    context.strokeRect(
      205,
      260,
      770,
      310
    );

    if (project.type === 'portfolio') {

      context.fillStyle = project.accent;
      context.font = 'bold 60px Arial';

      context.fillText('DEVELOPER', 260, 365);
      context.fillText('PORTFOLIO', 260, 435);

      context.fillStyle = '#8DAA9A';
      context.font = '20px Arial';

      context.fillText(
        'Creative Web Experiences',
        265,
        490
      );

    } else if (project.type === 'coffee') {

      context.fillStyle = '#D8A56D';
      context.font = 'bold 53px Georgia';

      context.fillText('COFFEE', 260, 390);

      context.fillStyle = '#E8D8C5';
      context.font = '25px Georgia';

      context.fillText(
        'CRAFTED FOR YOU',
        266,
        440
      );

    } else {

      context.fillStyle = project.accent;
      context.font = 'bold 52px Arial';

      context.fillText('CUSTOMER', 260, 375);
      context.fillText('GROWTH', 260, 440);

      context.fillStyle = '#9EB7AA';
      context.font = '19px Arial';

      context.fillText(
        'Digital Loyalty & Management',
        265,
        490
      );

    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    return texture;

  }

  // ==========================================
  // FACTORY WORLD
  // ==========================================

  private createFactoryWorld(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const beltMaterial = new THREE.MeshStandardMaterial({

      color: 0x14231D,
      metalness: 0.83,
      roughness: 0.36

    });

    const beltGeometry = new THREE.BoxGeometry(
      5.3,
      0.2,
      13
    );

    const belt = new THREE.Mesh(
      beltGeometry,
      beltMaterial
    );

    belt.position.set(0, -2.2, -40);

    this.scene.add(belt);

    this.disposables.push(
      beltGeometry,
      beltMaterial
    );

    const railMaterial = new THREE.MeshStandardMaterial({

      color: 0x318F70,
      metalness: 0.8,
      roughness: 0.3

    });

    for (const side of [-1, 1]) {

      const geometry = new THREE.BoxGeometry(
        0.12,
        0.3,
        13
      );

      const rail = new THREE.Mesh(
        geometry,
        railMaterial
      );

      rail.position.set(
        side * 2.55,
        -1.98,
        -40
      );

      this.scene.add(rail);

      this.disposables.push(geometry);

    }

    this.disposables.push(railMaterial);

    const boxGeometry = new THREE.BoxGeometry(
      0.65,
      0.65,
      0.65
    );

    const boxMaterial = new THREE.MeshStandardMaterial({

      color: 0x217D59,
      metalness: 0.45,
      roughness: 0.42

    });

    for (let i = 0; i < 12; i++) {

      const box = new THREE.Mesh(
        boxGeometry,
        boxMaterial
      );

      box.position.set(
        Math.sin(i * 2.1) * 1.35,
        -1.75,
        -34 - i * 0.9
      );

      box.rotation.y = i * 0.27;

      this.scene.add(box);

      this.conveyorBoxes.push(box);

    }

    this.disposables.push(
      boxGeometry,
      boxMaterial
    );

    this.createRobotArm(THREE, -1);
    this.createRobotArm(THREE, 1);

  }

  // ==========================================
  // ROBOT ARMS
  // ==========================================

  private createRobotArm(
    THREE: typeof import('three'),
    side: number
  ): void {

    if (!this.scene) return;

    const group = new THREE.Group();

    group.position.set(
      side * 3.15,
      -1.55,
      -40
    );

    const baseMaterial = new THREE.MeshStandardMaterial({

      color: 0x253B33,
      metalness: 0.9,
      roughness: 0.3

    });

    const accentMaterial = new THREE.MeshStandardMaterial({

      color: 0x31D99A,
      emissive: 0x086B43,
      emissiveIntensity: 1.4,
      metalness: 0.72,
      roughness: 0.25

    });

    const jointMaterial = new THREE.MeshStandardMaterial({

      color: 0x748C80,
      metalness: 0.9,
      roughness: 0.25

    });

    const baseGeometry = new THREE.CylinderGeometry(
      0.36,
      0.48,
      0.3,
      20
    );

    const base = new THREE.Mesh(
      baseGeometry,
      baseMaterial
    );

    base.position.y = 0.15;

    group.add(base);

    const p0 = new THREE.Vector3(0, 0.35, 0);

    const p1 = new THREE.Vector3(
      -side * 0.55,
      1.15,
      0
    );

    const p2 = new THREE.Vector3(
      -side * 0.9,
      1.82,
      0.1
    );

    const p3 = new THREE.Vector3(
      -side * 0.65,
      2.15,
      0.13
    );

    this.addRobotSegment(
      THREE, group, p0, p1, 0.17, baseMaterial
    );

    this.addRobotSegment(
      THREE, group, p1, p2, 0.13, accentMaterial
    );

    this.addRobotSegment(
      THREE, group, p2, p3, 0.085, jointMaterial
    );

    const jointGeometry = new THREE.SphereGeometry(
      0.2,
      12,
      12
    );

    [p1, p2].forEach(point => {

      const joint = new THREE.Mesh(
        jointGeometry,
        jointMaterial
      );

      joint.position.copy(point);

      group.add(joint);

    });

    this.scene.add(group);

    this.robotArms.push(group);

    this.disposables.push(
      baseGeometry,
      jointGeometry,
      baseMaterial,
      accentMaterial,
      jointMaterial
    );

  }

  private addRobotSegment(
    THREE: typeof import('three'),
    group: THREE_TYPES.Group,
    start: THREE_TYPES.Vector3,
    end: THREE_TYPES.Vector3,
    radius: number,
    material: THREE_TYPES.Material
  ): void {

    const direction = end.clone().sub(start);

    const length = direction.length();

    const geometry = new THREE.CylinderGeometry(
      radius * 0.82,
      radius,
      length,
      12
    );

    const mesh = new THREE.Mesh(
      geometry,
      material
    );

    mesh.position.copy(start)
      .add(end)
      .multiplyScalar(0.5);

    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize()
    );

    group.add(mesh);

    this.disposables.push(geometry);

  }

  // ==========================================
  // DIGITAL CITY
  // ==========================================

  private createCityWorld(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const buildingMaterials = [

      new THREE.MeshStandardMaterial({

        color: 0x101F30,
        metalness: 0.7,
        roughness: 0.45

      }),

      new THREE.MeshStandardMaterial({

        color: 0x172B3C,
        metalness: 0.75,
        roughness: 0.38

      })

    ];

    for (let sideIndex = 0; sideIndex < 2; sideIndex++) {

      const side = sideIndex === 0 ? -1 : 1;

      for (let i = 0; i < 6; i++) {

        const height = 4.5 + ((i * 7) % 4) * 1.1;

        const geometry = new THREE.BoxGeometry(
          2.25,
          height,
          2.8
        );

        const material =
          buildingMaterials[(i + sideIndex) % 2];

        const building = new THREE.Mesh(
          geometry,
          material
        );

        building.position.set(
          side * 4.15,
          -2.7 + height / 2,
          -53 - i * 3.15
        );

        this.scene.add(building);

        this.disposables.push(geometry);

      }

    }

    this.disposables.push(
      ...buildingMaterials
    );

    const windowGeometry = new THREE.BoxGeometry(
      0.34,
      0.19,
      0.045
    );

    const windowMaterial = new THREE.MeshStandardMaterial({

      color: 0x83DCFF,
      emissive: 0x267BBA,
      emissiveIntensity: 1.5,
      roughness: 0.2

    });

    const windows = new THREE.InstancedMesh(
      windowGeometry,
      windowMaterial,
      144
    );

    const dummy = new THREE.Object3D();

    let index = 0;

    for (const side of [-1, 1]) {

      for (let building = 0; building < 6; building++) {

        const depthZ = -53 - building * 3.15;

        for (let floor = 0; floor < 4; floor++) {

          for (let column = 0; column < 2; column++) {

            const x =
              side * 4.15 +
              (column === 0 ? -0.53 : 0.53);

            const y =
              -2.7 + 0.65 + floor * 0.88;

            const z = depthZ + 1.43;

            dummy.position.set(x, y, z);

            dummy.updateMatrix();

            windows.setMatrixAt(
              index++,
              dummy.matrix
            );

          }

        }

      }

    }

    windows.count = index;
    windows.instanceMatrix.needsUpdate = true;

    this.scene.add(windows);

    this.disposables.push(
      windowGeometry,
      windowMaterial
    );

  }

  // ==========================================
  // CONTACT PORTAL
  // ==========================================

  private createContactWorld(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const portal = new THREE.Group();

    portal.position.set(0, 0, -80);

    const specifications = [

      {
        radius: 2.3,
        thickness: 0.09,
        color: 0x28D995
      },

      {
        radius: 1.9,
        thickness: 0.035,
        color: 0x68E9B7
      }

    ];

    specifications.forEach(spec => {

      const geometry = new THREE.TorusGeometry(
        spec.radius,
        spec.thickness,
        12,
        100
      );

      const material = new THREE.MeshStandardMaterial({

        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 1.5,
        metalness: 0.72,
        roughness: 0.2

      });

      const ring = new THREE.Mesh(
        geometry,
        material
      );

      portal.add(ring);

      this.disposables.push(
        geometry,
        material
      );

    });

    const pillarGeometry = new THREE.BoxGeometry(
      0.09,
      5,
      0.1
    );

    const pillarMaterial = new THREE.MeshBasicMaterial({

      color: 0x27D995

    });

    for (const side of [-1, 1]) {

      const pillar = new THREE.Mesh(
        pillarGeometry,
        pillarMaterial
      );

      pillar.position.set(
        side * 2.6,
        0,
        0
      );

      portal.add(pillar);

    }

    this.scene.add(portal);

    this.disposables.push(
      pillarGeometry,
      pillarMaterial
    );

    const canvas = document.createElement('canvas');

    canvas.width = 1024;
    canvas.height = 256;

    const context = canvas.getContext('2d')!;

    context.fillStyle = '#F0FFF6';
    context.textAlign = 'center';
    context.font = 'bold 64px Arial';

    context.fillText(
      "LET'S BUILD SOMETHING",
      512,
      105
    );

    context.fillStyle = '#54DEA1';
    context.font = '30px Arial';

    context.fillText(
      'ABDALLAH AYMAN / FULL-STACK DEVELOPER',
      512,
      165
    );

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    const spriteMaterial = new THREE.SpriteMaterial({

      map: texture,
      transparent: true,
      depthWrite: false

    });

    const sprite = new THREE.Sprite(spriteMaterial);

    sprite.position.set(0, 3.2, -80);

    sprite.scale.set(5.6, 1.4, 1);

    this.scene.add(sprite);

    this.disposables.push(
      texture,
      spriteMaterial
    );

  }

  // ==========================================
  // WORLD PARTICLES
  // ==========================================

  private createWorldParticles(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const count = 900;

    const positions = new Float32Array(count * 3);

    const basePositions = new Float32Array(count * 3);

    const phases = new Float32Array(count);

    const speeds = new Float32Array(count);

    const random = (value: number): number => {

      const x =
        Math.sin(value * 127.1) * 43758.5453;

      return x - Math.floor(x);

    };

    for (let i = 0; i < count; i++) {

      const offset = i * 3;

      const x = (random(i + 1) - 0.5) * 22;

      const y = (random(i + 101) - 0.5) * 13;

      const z = 5 - random(i + 201) * 95;

      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = z;

      basePositions[offset] = x;
      basePositions[offset + 1] = y;
      basePositions[offset + 2] = z;

      phases[i] =
        random(i + 301) * Math.PI * 2;

      speeds[i] =
        0.15 + random(i + 401) * 0.35;

    }

    const geometry = new THREE.BufferGeometry();

    const attribute = new THREE.Float32BufferAttribute(
      positions,
      3
    );

    attribute.setUsage(THREE.DynamicDrawUsage);

    geometry.setAttribute(
      'position',
      attribute
    );

    const material = new THREE.PointsMaterial({

      color: 0x53DFA8,
      size: 0.035,
      transparent: true,
      opacity: 0.48,
      sizeAttenuation: true,
      depthWrite: false

    });

    const points = new THREE.Points(
      geometry,
      material
    );

    points.frustumCulled = false;

    this.scene.add(points);

    this.backgroundParticles = points;

    this.particlePositions = positions;
    this.particleBasePositions = basePositions;
    this.particlePhases = phases;
    this.particleSpeeds = speeds;

    this.disposables.push(
      geometry,
      material
    );

  }

  // ==========================================
  // ANIMATE ENVIRONMENTS
  // ==========================================

  private animateWorld(deltaTime: number): void {

    this.backgroundTime += deltaTime;

    // Floating screens.

    for (const screen of this.galleryScreens) {

      screen.group.position.y =
        screen.baseY +
        Math.sin(
          this.backgroundTime * 0.55 + screen.phase
        ) * 0.055;

    }

    // Conveyor boxes.

    for (const box of this.conveyorBoxes) {

      box.position.z -= deltaTime * 1.15;

      if (box.position.z < -46) {
        box.position.z = -34;
      }

      box.rotation.y += deltaTime * 0.12;

    }

    // Robot arms.

    this.robotArms.forEach((arm, index) => {

      arm.rotation.z =
        Math.sin(
          this.backgroundTime * 0.6 + index
        ) * 0.075;

    });

    // Particles.

    if (
      !this.backgroundParticles ||
      !this.particlePositions ||
      !this.particleBasePositions ||
      !this.particlePhases ||
      !this.particleSpeeds
    ) {
      return;
    }

    const count = this.particlePhases.length;

    for (let i = 0; i < count; i++) {

      const offset = i * 3;

      const phase = this.particlePhases[i];

      const time =
        this.backgroundTime * this.particleSpeeds[i];

      this.particlePositions[offset] =
        this.particleBasePositions[offset] +
        Math.sin(time + phase) * 0.09;

      this.particlePositions[offset + 1] =
        this.particleBasePositions[offset + 1] +
        Math.cos(time * 0.8 + phase) * 0.13;

      this.particlePositions[offset + 2] =
        this.particleBasePositions[offset + 2] +
        Math.sin(time * 0.5 + phase) * 0.045;

    }

    const attribute =
      this.backgroundParticles.geometry.getAttribute('position');

    attribute.needsUpdate = true;

  }

  // ==========================================
  // WAIT FOR PORTRAIT
  // ==========================================

  private async waitForPortraitImage():
    Promise<HTMLImageElement | null> {

    const deadline = Date.now() + 12000;

    while (
      !this.destroyed &&
      Date.now() < deadline
    ) {

      const image =
        document.querySelector<HTMLImageElement>(
          '.portrait-card img'
        );

      if (image) {

        const loaded = await this.waitForImage(image);

        if (loaded) {
          this.heroVisual =
            image.closest('.hero-visual') ?? undefined;

          return image;
        }

      }

      await new Promise(resolve =>
        window.setTimeout(resolve, 200)
      );

    }

    return null;

  }

  private waitForImage(
    image: HTMLImageElement
  ): Promise<boolean> {

    if (image.complete) {

      return Promise.resolve(
        image.naturalWidth > 0
      );

    }

    return new Promise(resolve => {

      let finished = false;

      const finish = (success: boolean) => {

        if (finished) return;

        finished = true;

        window.clearTimeout(timeout);

        image.removeEventListener('load', onLoad);
        image.removeEventListener('error', onError);

        resolve(success);

      };

      const onLoad = () => finish(true);
      const onError = () => finish(false);

      const timeout = window.setTimeout(
        () => finish(false),
        8000
      );

      image.addEventListener('load', onLoad, {
        once: true
      });

      image.addEventListener('error', onError, {
        once: true
      });

    });

  }

  // ==========================================
  // VOXEL PORTRAIT
  // ==========================================

  private async createVoxelPortrait(
    THREE: typeof import('three'),
    image: HTMLImageElement
  ): Promise<boolean> {

    if (!this.scene) return false;

    const columns = 400;
    const rows = 512;

    this.voxelColumns = columns;
    this.voxelRows = rows;

    const canvas = document.createElement('canvas');

    canvas.width = columns;
    canvas.height = rows;

    const context = canvas.getContext('2d', {
      willReadFrequently: true
    });

    if (!context) return false;

    // Image crop.

    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;

    const targetAspect = columns / rows;
    const sourceAspect = sourceWidth / sourceHeight;

    let sx = 0;
    let sy = 0;

    let cropWidth = sourceWidth;
    let cropHeight = sourceHeight;

    if (sourceAspect > targetAspect) {

      cropWidth = sourceHeight * targetAspect;

      sx = (sourceWidth - cropWidth) / 2;

    } else {

      cropHeight = sourceWidth / targetAspect;

      sy = (sourceHeight - cropHeight) / 2;

    }

    try {

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';

      context.drawImage(
        image,
        sx,
        sy,
        cropWidth,
        cropHeight,
        0,
        0,
        columns,
        rows
      );

    } catch (error) {

      console.error(
        'Portrait image drawing failed:',
        error
      );

      return false;

    }

    let pixels: ImageData;

    try {

      pixels = context.getImageData(
        0,
        0,
        columns,
        rows
      );

    } catch (error) {

      console.error(
        'Portrait image pixel access failed.',
        error
      );

      return false;

    }

    const data = pixels.data;

    // Count visible pixels.

    let visibleCount = 0;

    for (let i = 0; i < data.length; i += 4) {

      if (data[i + 3] > 12) {
        visibleCount++;
      }

    }

    if (visibleCount < 100) return false;

    // Create group.

    const group = new THREE.Group();

    group.position.set(2.15, 0.05, 0);

    const worldWidth = 3.6;

    const voxelWidth = worldWidth / columns;

    const voxelHeight = worldWidth * rows / columns;

    this.voxelWidth = voxelWidth;

    // FIX: This property is now declared in the class.

    this.voxelHeight = voxelHeight;

    const voxelXYScale = voxelWidth * 0.94;

    this.voxelXYScale = voxelXYScale;

    const geometry = new THREE.BoxGeometry(
      1,
      1,
      1
    );

    const material = new THREE.MeshStandardMaterial({

      roughness: 0.72,
      metalness: 0.06

    });

    const voxels = new THREE.InstancedMesh(
      geometry,
      material,
      visibleCount
    );

    voxels.instanceMatrix.setUsage(
      THREE.DynamicDrawUsage
    );

    voxels.frustumCulled = false;

    const basePositions = new Float32Array(
      visibleCount * 3
    );

    const currentPositions = new Float32Array(
      visibleCount * 3
    );

    const depthScales = new Float32Array(
      visibleCount
    );

    const gridIndex = new Int32Array(
      columns * rows
    );

    gridIndex.fill(-1);

    const dummy = new THREE.Object3D();

    const color = new THREE.Color();

    let index = 0;

    // Build voxels.

    for (let row = 0; row < rows; row++) {

      for (let column = 0; column < columns; column++) {

        const pixelIndex =
          (row * columns + column) * 4;

        const red = data[pixelIndex];
        const green = data[pixelIndex + 1];
        const blue = data[pixelIndex + 2];
        const alpha = data[pixelIndex + 3];

        if (alpha <= 12) continue;

        const brightness =
          (red + green + blue) / 765;

        const x =
          (column - (columns - 1) / 2) * voxelWidth;

        const y =
          ((rows - 1) / 2 - row) * voxelWidth;

        const depth =
          (brightness - 0.5) * 0.18;

        const offset = index * 3;

        basePositions[offset] = x;
        basePositions[offset + 1] = y;
        basePositions[offset + 2] = depth;

        currentPositions[offset] = x;
        currentPositions[offset + 1] = y;
        currentPositions[offset + 2] = depth;

        const depthScale =
          voxelWidth * (0.72 + brightness * 0.42);

        depthScales[index] = depthScale;

        gridIndex[row * columns + column] = index;

        dummy.position.set(x, y, depth);

        dummy.scale.set(
          voxelXYScale,
          voxelXYScale,
          depthScale
        );

        dummy.updateMatrix();

        voxels.setMatrixAt(
          index,
          dummy.matrix
        );

        color.setRGB(
          red / 255,
          green / 255,
          blue / 255,
          THREE.SRGBColorSpace
        );

        voxels.setColorAt(
          index,
          color
        );

        index++;

      }

    }

    voxels.instanceMatrix.needsUpdate = true;

    if (voxels.instanceColor) {
      voxels.instanceColor.needsUpdate = true;
    }

    voxels.computeBoundingSphere();

    group.add(voxels);

    this.scene.add(group);

    // Store references.

    this.portraitGroup = group;
    this.voxelMesh = voxels;
    this.mainObject = group;

    this.voxelBasePositions = basePositions;
    this.voxelCurrentPositions = currentPositions;
    this.voxelDepthScales = depthScales;
    this.voxelGridIndex = gridIndex;

    this.voxelCount = index;

    this.interactionDummy = new THREE.Object3D();

    this.disposables.push(
      geometry,
      material
    );

    // Hide original photo.

    this.portraitElement =
      image.closest<HTMLElement>('.portrait-card') ?? undefined;

    if (this.portraitElement) {

      this.originalPortraitOpacity =
        this.portraitElement.style.opacity;

      this.portraitElement.style.opacity = '0';

    }

    this.heroVisual?.classList.add('voxel-ready');

    console.log(`Created ${index} portrait voxels.`);

    console.log(`Resolution: ${columns} x ${rows}`);

    return true;

  }

  // ==========================================
  // POINTER INTERACTION
  // ==========================================

  private setupVoxelInteraction(
    THREE: typeof import('three')
  ): void {

    if (!this.portraitGroup || !this.camera) {
      return;
    }

    this.raycaster = new THREE.Raycaster();

    this.pointerNdc = new THREE.Vector2();

    this.interactionPlane = new THREE.Plane();

    this.intersectionPoint = new THREE.Vector3();

    this.pointerLocalPoint = new THREE.Vector3();

    this.interactionOrigin = new THREE.Vector3();

    this.interactionNormal = new THREE.Vector3();

    window.addEventListener(
      'pointermove',
      this.handlePointerMove,
      { passive: true }
    );

    window.addEventListener(
      'blur',
      this.handlePointerLeave
    );

  }

  private handlePointerMove = (
    event: PointerEvent
  ): void => {

    if (
      event.pointerType === 'touch' ||
      this.scrollProgress > 0.13 ||
      !this.portraitGroup ||
      !this.camera ||
      !this.raycaster ||
      !this.pointerNdc ||
      !this.interactionPlane ||
      !this.intersectionPoint ||
      !this.pointerLocalPoint ||
      !this.interactionOrigin ||
      !this.interactionNormal
    ) {

      this.deactivatePointer();

      return;

    }

    this.pointerNdc.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1
    );

    this.portraitGroup.updateMatrixWorld(true);

    this.interactionOrigin
      .set(0, 0, 0)
      .applyMatrix4(this.portraitGroup.matrixWorld);

    this.interactionNormal
      .set(0, 0, 1)
      .transformDirection(this.portraitGroup.matrixWorld);

    this.interactionPlane.setFromNormalAndCoplanarPoint(
      this.interactionNormal,
      this.interactionOrigin
    );

    this.raycaster.setFromCamera(
      this.pointerNdc,
      this.camera
    );

    const intersection =
      this.raycaster.ray.intersectPlane(
        this.interactionPlane,
        this.intersectionPoint
      );

    if (!intersection) {

      this.deactivatePointer();

      return;

    }

    this.pointerLocalPoint.copy(
      this.intersectionPoint
    );

    this.portraitGroup.worldToLocal(
      this.pointerLocalPoint
    );

    this.pointerLocalX =
      this.pointerLocalPoint.x;

    this.pointerLocalY =
      this.pointerLocalPoint.y;

    const insidePortrait =

      Math.abs(this.pointerLocalX) <=
      this.voxelColumns * this.voxelWidth / 2 &&

      Math.abs(this.pointerLocalY) <=
      this.voxelHeight / 2;

    if (!insidePortrait) {

      this.deactivatePointer();

      return;

    }

    this.pointerActive = true;

    this.interactionDirty = true;

    this.collectNearbyVoxels();

  };

  private handlePointerLeave = (): void => {

    this.deactivatePointer();

  };

  private deactivatePointer(): void {

    if (!this.pointerActive) return;

    this.pointerActive = false;

    this.interactionDirty = true;

  }

  // ==========================================
  // COLLECT NEARBY VOXELS
  // ==========================================

  private collectNearbyVoxels(): void {

    if (
      !this.voxelGridIndex ||
      !this.voxelBasePositions ||
      !this.voxelWidth
    ) {
      return;
    }

    const radius = Math.ceil(
      0.48 / this.voxelWidth
    );

    const centerColumn = Math.round(
      this.pointerLocalX / this.voxelWidth +
      (this.voxelColumns - 1) / 2
    );

    const centerRow = Math.round(
      (this.voxelRows - 1) / 2 -
      this.pointerLocalY / this.voxelWidth
    );

    const startColumn = Math.max(
      0,
      centerColumn - radius
    );

    const endColumn = Math.min(
      this.voxelColumns - 1,
      centerColumn + radius
    );

    const startRow = Math.max(
      0,
      centerRow - radius
    );

    const endRow = Math.min(
      this.voxelRows - 1,
      centerRow + radius
    );

    const radiusSquared = 0.48 * 0.48;

    for (let row = startRow; row <= endRow; row++) {

      for (
        let column = startColumn;
        column <= endColumn;
        column++
      ) {

        const index =
          this.voxelGridIndex[
            row * this.voxelColumns + column
          ];

        if (index < 0) continue;

        const offset = index * 3;

        const dx =
          this.voxelBasePositions[offset] -
          this.pointerLocalX;

        const dy =
          this.voxelBasePositions[offset + 1] -
          this.pointerLocalY;

        if (
          dx * dx + dy * dy <= radiusSquared
        ) {

          this.activeVoxelIndices.add(index);

        }

      }

    }

  }

  // ==========================================
  // UPDATE VOXELS
  // ==========================================

  private updateVoxelInteraction(
    deltaTime: number
  ): void {

    if (
      !this.interactionDirty ||
      !this.voxelMesh ||
      !this.voxelBasePositions ||
      !this.voxelCurrentPositions ||
      !this.voxelDepthScales ||
      !this.interactionDummy
    ) {
      return;
    }

    const smoothing =
      1 - Math.exp(-16 * deltaTime);

    let moving = false;

    const removeIndices: number[] = [];

    for (const index of this.activeVoxelIndices) {

      const offset = index * 3;

      const baseX = this.voxelBasePositions[offset];

      const baseY = this.voxelBasePositions[offset + 1];

      const baseZ = this.voxelBasePositions[offset + 2];

      let targetX = baseX;
      let targetY = baseY;
      let targetZ = baseZ;

      let influenced = false;

      if (this.pointerActive) {

        const dx = baseX - this.pointerLocalX;

        const dy = baseY - this.pointerLocalY;

        const distance = Math.sqrt(
          dx * dx + dy * dy
        );

        if (distance < this.pointerRadius) {

          const influence =
            1 - distance / this.pointerRadius;

          const force =
            influence * influence * this.pointerStrength;

          if (distance > 0.0001) {

            targetX += dx / distance * force;

            targetY += dy / distance * force;

          }

          targetZ += influence * this.pointerDepth;

          influenced = true;

        }

      }

      const currentX =
        this.voxelCurrentPositions[offset];

      const currentY =
        this.voxelCurrentPositions[offset + 1];

      const currentZ =
        this.voxelCurrentPositions[offset + 2];

      const nextX =
        currentX + (targetX - currentX) * smoothing;

      const nextY =
        currentY + (targetY - currentY) * smoothing;

      const nextZ =
        currentZ + (targetZ - currentZ) * smoothing;

      this.voxelCurrentPositions[offset] = nextX;
      this.voxelCurrentPositions[offset + 1] = nextY;
      this.voxelCurrentPositions[offset + 2] = nextZ;

      const settled =

        Math.abs(targetX - nextX) < 0.0005 &&

        Math.abs(targetY - nextY) < 0.0005 &&

        Math.abs(targetZ - nextZ) < 0.0005;

      if (!settled) {

        moving = true;

      } else if (!influenced) {

        removeIndices.push(index);

      }

      this.interactionDummy.position.set(
        nextX,
        nextY,
        nextZ
      );

      this.interactionDummy.scale.set(
        this.voxelXYScale,
        this.voxelXYScale,
        this.voxelDepthScales[index]
      );

      this.interactionDummy.updateMatrix();

      this.voxelMesh.setMatrixAt(
        index,
        this.interactionDummy.matrix
      );

    }

    for (const index of removeIndices) {

      this.activeVoxelIndices.delete(index);

    }

    this.voxelMesh.instanceMatrix.needsUpdate = true;

    this.interactionDirty = moving;

  }

  // ==========================================
  // FALLBACK OBJECT
  // ==========================================

  private createFallbackObject(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const geometry = new THREE.IcosahedronGeometry(
      1.2,
      2
    );

    const material = new THREE.MeshStandardMaterial({

      color: 0x20C989,
      wireframe: true,
      metalness: 0.6,
      roughness: 0.3

    });

    const mesh = new THREE.Mesh(
      geometry,
      material
    );

    mesh.position.set(2, 0, 0);

    this.scene.add(mesh);

    this.mainObject = mesh;

    this.disposables.push(
      geometry,
      material
    );

  }

  // ==========================================
  // RESIZE
  // ==========================================

  private resize = (): void => {

    if (!this.renderer || !this.camera) {
      return;
    }

    const width = window.innerWidth;

    const height = window.innerHeight;

    if (!width || !height) return;

    this.camera.aspect = width / height;

    this.camera.updateProjectionMatrix();

    this.renderer.setSize(
      width,
      height,
      false
    );

  };

  // ==========================================
  // RENDER LOOP
  // ==========================================

  private animate = (): void => {

    if (
      this.destroyed ||
      !this.renderer ||
      !this.scene ||
      !this.camera
    ) {
      return;
    }

    this.animationId = requestAnimationFrame(
      this.animate
    );

    const currentTime = performance.now();

    const deltaTime =
      this.lastFrameTime === 0
        ? 1 / 60
        : Math.min(
            (currentTime - this.lastFrameTime) / 1000,
            0.05
          );

    this.lastFrameTime = currentTime;

    this.animateWorld(deltaTime);

    this.updateVoxelInteraction(deltaTime);

    if (this.cameraTarget) {

      this.camera.lookAt(
        this.cameraTarget
      );

    }

    this.renderer.render(
      this.scene,
      this.camera
    );

  };

  // ==========================================
  // CLEANUP
  // ==========================================

  ngOnDestroy(): void {

    this.destroyed = true;

    this.scrollCleanup?.();

    this.scrollCleanup = undefined;

    if (isPlatformBrowser(this.platformId)) {

      window.removeEventListener(
        'resize',
        this.resize
      );

      window.removeEventListener(
        'pointermove',
        this.handlePointerMove
      );

      window.removeEventListener(
        'blur',
        this.handlePointerLeave
      );

      cancelAnimationFrame(
        this.animationId
      );

    }

    if (this.portraitElement) {

      this.portraitElement.style.opacity =
        this.originalPortraitOpacity;

    }

    this.heroVisual?.classList.remove(
      'voxel-ready'
    );

    for (const resource of this.disposables) {

      resource.dispose();

    }

    this.disposables = [];

    this.scene?.clear();

    this.renderer?.dispose();

    this.renderer?.domElement.remove();

    this.renderer = undefined;
    this.scene = undefined;
    this.camera = undefined;
    this.cameraTarget = undefined;

    this.mainObject = undefined;
    this.portraitGroup = undefined;
    this.voxelMesh = undefined;

    this.voxelBasePositions = undefined;
    this.voxelCurrentPositions = undefined;
    this.voxelDepthScales = undefined;
    this.voxelGridIndex = undefined;

    this.voxelCount = 0;

    this.activeVoxelIndices.clear();

    this.galleryScreens = [];
    this.conveyorBoxes = [];
    this.robotArms = [];

    this.backgroundParticles = undefined;

    this.particlePositions = undefined;
    this.particleBasePositions = undefined;
    this.particlePhases = undefined;
    this.particleSpeeds = undefined;

    this.raycaster = undefined;
    this.pointerNdc = undefined;

    this.interactionPlane = undefined;
    this.intersectionPoint = undefined;
    this.pointerLocalPoint = undefined;

    this.interactionOrigin = undefined;
    this.interactionNormal = undefined;
    this.interactionDummy = undefined;

    this.portraitElement = undefined;
    this.heroVisual = undefined;

    this.pointerActive = false;
    this.interactionDirty = false;

    this.scrollProgress = 0;
    this.backgroundTime = 0;
    this.lastFrameTime = 0;

  }

}
