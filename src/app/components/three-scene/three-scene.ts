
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

type CodeTypingStream = {
  sprite: THREE_TYPES.Sprite;
  texture: THREE_TYPES.CanvasTexture;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  lines: string[];
  side: number;
  baseX: number;
  baseY: number;
  phase: number;
  baseOpacity: number;
  typingSpeed: number;
  elapsed: number;
  totalCharacters: number;
  lastVisibleCharacters: number;
};

type CodeMorphScene = {
  points: THREE_TYPES.Points;
  positionAttribute: THREE_TYPES.BufferAttribute;
  material: THREE_TYPES.PointsMaterial;
  fromPositions: Float32Array;
  toPositions: Float32Array;
  sectionIndex: number;
  baseZ: number;
  phase: number;
};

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
  // INTERACTIVE CODE PORTRAIT
  // ==========================================

  private heroVisual?: HTMLElement;
  private portraitElement?: HTMLElement;
  private portraitCanvas?: HTMLCanvasElement;
  private portraitContext?: CanvasRenderingContext2D;

  private portraitGlyphs: Array<{
    char: string;
    x: number;
    y: number;
    scatterX: number;
    scatterY: number;
    alpha: number;
    color: string;
    size: number;
    phase: number;
  }> = [];

  private portraitReveal = 0;
  private portraitRevealTarget = 0;
  private portraitAnimating = false;

  // ==========================================
  // ENVIRONMENTS
  // ==========================================

  private codeStreams: CodeTypingStream[] = [];
  private codeMorphScenes: CodeMorphScene[] = [];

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
        Math.min(
          window.devicePixelRatio || 1,
          window.innerWidth <= 760 ? 1 : window.innerWidth <= 1100 ? 1.15 : 1.35
        )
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
      this.createCodeStreams(THREE);
      this.createCodeTransformationWorld(THREE);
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
          this.createCodePortraitOverlay(portraitImage);

        if (!success) {
          console.warn('Code portrait overlay could not be created. Showing the original photo.');
        }

      } else {

        console.warn(
          'Portrait unavailable. The 3D background will run without the portrait overlay.'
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

          // Front-End: move into the holographic interface station.
          {
            camera: { x: -0.25, y: 0.15, z: -5 },
            target: { x: 0, y: 0, z: -12 }
          },

          // Back-End: travel deeper into the connected server network.
          {
            camera: { x: 0.25, y: 0.18, z: -13 },
            target: { x: 0, y: 0, z: -20 }
          },

          // Projects: reveal the three-card particle gallery.
          {
            camera: { x: 0, y: 0.15, z: -21 },
            target: { x: 0, y: 0, z: -28 }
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

        const sectionIds = [
          'hero',
          'frontend',
          'backend',
          'projects',
          'workflow',
          'architecture',
          'contact'
        ];

        const totalScroll = Math.max(
          1,
          ScrollTrigger.maxScroll(window)
        );

        const stagePositions = stages.map((_, index) => {
          if (index === 0) return 0;

          const section = document.getElementById(sectionIds[index]);
          const absoluteTop = section
            ? section.getBoundingClientRect().top + window.scrollY
            : totalScroll * index / (stages.length - 1);

          const desiredPosition = (absoluteTop / totalScroll) * 6;
          const latestAllowed = 6 - (stages.length - 1 - index) * 0.02;

          return Math.min(
            latestAllowed,
            Math.max(0, desiredPosition)
          );
        });

        // Keep stage anchors ordered even on unusually short layouts.
        for (let index = 1; index < stagePositions.length; index++) {
          stagePositions[index] = Math.max(
            stagePositions[index],
            stagePositions[index - 1] + 0.02
          );
        }

        // Morph scenes use the same measured scroll anchors as the camera.
        this.codeMorphScenes.forEach((morphScene, index) => {
          morphScene.sectionIndex = stagePositions[index + 1];
        });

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

            }
          }

        });

        for (let i = 1; i < stages.length; i++) {

          const position = stagePositions[i - 1];
          const duration = Math.max(
            0.02,
            stagePositions[i] - stagePositions[i - 1]
          );

          timeline.to(
            this.camera!.position,
            {
              ...stages[i].camera,
              duration,
              ease: 'none'
            },
            position
          );

          timeline.to(
            this.cameraTarget!,
            {
              ...stages[i].target,
              duration,
              ease: 'none'
            },
            position
          );

        }

        // Hold the final camera position through any remaining document scroll.
        const finalHoldDuration = Math.max(
          0,
          6 - stagePositions[stagePositions.length - 1]
        );

        if (finalHoldDuration > 0) {
          timeline.to(
            this.camera!.position,
            {
              ...stages[stages.length - 1].camera,
              duration: finalHoldDuration,
              ease: 'none'
            },
            stagePositions[stagePositions.length - 1]
          );

          timeline.to(
            this.cameraTarget!,
            {
              ...stages[stages.length - 1].target,
              duration: finalHoldDuration,
              ease: 'none'
            },
            stagePositions[stagePositions.length - 1]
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
      console.log('Interactive Code Portrait initialized.');
      console.log('Background Code Streams initialized.');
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
  // BACKGROUND CODE STREAMS
  // ==========================================

  private createCodeStreams(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    // Each pair is anchored to a different side of the camera path.
    // The code is typed in place instead of travelling across the screen.
    const snippets: string[][] = [
      [
        'const scene = new THREE.Scene();',
        'const camera = new PerspectiveCamera(42);',
        'renderer.setPixelRatio(devicePixelRatio);',
        'scene.add(createExperience());',
        'await renderer.compileAsync(scene, camera);',
        'requestAnimationFrame(render);'
      ],
      [
        'interface DeveloperProfile {',
        '  name: string;',
        '  role: "Full-Stack Developer";',
        '  skills: Technology[];',
        '  projects: Project[];',
        '}'
      ],
      [
        'async function loadProjects() {',
        '  const response = await fetch("/api");',
        '  if (!response.ok) throw new Error();',
        '  return response.json();',
        '}'
      ],
      [
        'class PortfolioEngine extends Scene {',
        '  private camera: PerspectiveCamera;',
        '  initialize(renderer: WebGLRenderer) {',
        '    renderer.setAnimationLoop(this.render);',
        '  }',
        '}'
      ],
      [
        'const experience = {',
        '  design: "precise",',
        '  technology: "modern",',
        '  performance: "optimized",',
        '  status: "building";',
        '};'
      ],
      [
        'function connectSystems(data: Data) {',
        '  const result = validate(data);',
        '  return transform(result);',
        '}'
      ],
      [
        'export class ProjectsService {',
        '  constructor(private http: HttpClient) {}',
        '  getAll() {',
        '    return this.http.get<Project[]>("/api/projects");',
        '  }',
        '}'
      ],
      [
        'const animation = gsap.timeline({',
        '  scrollTrigger: {',
        '    trigger: ".scene-stage",',
        '    scrub: 1,',
        '    invalidateOnRefresh: true',
        '  }',
        '});'
      ],
      [
        'type AppState = {',
        '  ready: boolean;',
        '  activeSection: number;',
        '  reducedMotion: boolean;',
        '};',
        'const state: AppState = createState();'
      ],
      [
        'async function initializeApp() {',
        '  await loadConfiguration();',
        '  await connectServices();',
        '  await renderInterface();',
        '  return { ready: true };',
        '}'
      ],
      [
        'const pipeline = [',
        '  analyzeIdea,',
        '  designInterface,',
        '  buildFeatures,',
        '  testApplication,',
        '  deployProject',
        '];'
      ],
      [
        'function renderFrame(time: number) {',
        '  updateCamera(time);',
        '  updateParticles(time);',
        '  renderer.render(scene, camera);',
        '}'
      ]
    ];

    const depthBands = [
      -3.2,
      -16.8,
      -30.4,
      -44,
      -57.6,
      -71.2
    ];

    const yLanes = [
      1.28,
      -1.22,
      0.26,
      1.12,
      -1.08,
      0.12
    ];

    const random = (value: number): number => {
      const number = Math.sin(value * 127.1) * 43758.5453;
      return number - Math.floor(number);
    };

    for (let index = 0; index < snippets.length; index++) {

      const pairIndex = Math.floor(index / 2);
      const side = index % 2 === 0 ? -1 : 1;
      const lines = snippets[index];

      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 360;

      const context = canvas.getContext('2d');
      if (!context) continue;

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;

      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false
      });

      const sprite = new THREE.Sprite(material);
      const baseX = side * 2.55;

      sprite.position.set(
        baseX + side * 0.48,
        yLanes[pairIndex],
        depthBands[pairIndex]
      );

      sprite.scale.set(5.0, 1.875, 1);
      sprite.renderOrder = -2;

      this.scene.add(sprite);

      const totalCharacters = lines.reduce(
        (total, line) => total + line.length,
        0
      );

      const stream: CodeTypingStream = {
        sprite,
        texture,
        canvas,
        context,
        lines,
        side,
        baseX,
        baseY: yLanes[pairIndex],
        phase: random(index + 31) * Math.PI * 2,
        baseOpacity: 0.94 + random(index + 71) * 0.06,
        typingSpeed: 34 + random(index + 111) * 8,
        elapsed: 1.2 + (index % 3) * 0.62,
        totalCharacters,
        lastVisibleCharacters: -1
      };

      this.codeStreams.push(stream);
      this.disposables.push(texture, material);

      const initialCharacters = Math.min(
        totalCharacters,
        Math.floor(stream.elapsed * stream.typingSpeed)
      );

      this.drawTypingCode(stream, initialCharacters);
      stream.lastVisibleCharacters = initialCharacters;
    }

  }

  // ==========================================
  // CODE PARTICLE TRANSFORMATION WORLD
  // ==========================================

  private createCodeTransformationWorld(
    THREE: typeof import('three')
  ): void {

    if (!this.scene) return;

    const particleCount = 900;

    const random = (value: number): number => {
      const number = Math.sin(value * 127.1) * 43758.5453;
      return number - Math.floor(number);
    };

    type Segment = [number, number, number, number];

    const addRect = (
      segments: Segment[],
      x: number,
      y: number,
      width: number,
      height: number
    ): void => {
      const left = x - width / 2;
      const right = x + width / 2;
      const bottom = y - height / 2;
      const top = y + height / 2;

      segments.push(
        [left, bottom, right, bottom],
        [right, bottom, right, top],
        [right, top, left, top],
        [left, top, left, bottom]
      );
    };

    const addCircle = (
      segments: Segment[],
      x: number,
      y: number,
      radius: number,
      steps = 18
    ): void => {
      for (let step = 0; step < steps; step++) {
        const firstAngle = (step / steps) * Math.PI * 2;
        const secondAngle = ((step + 1) / steps) * Math.PI * 2;

        segments.push([
          x + Math.cos(firstAngle) * radius,
          y + Math.sin(firstAngle) * radius,
          x + Math.cos(secondAngle) * radius,
          y + Math.sin(secondAngle) * radius
        ]);
      }
    };

    const addLine = (
      segments: Segment[],
      x1: number,
      y1: number,
      x2: number,
      y2: number
    ): void => {
      segments.push([x1, y1, x2, y2]);
    };

    const createCodePositions = (seed: number): Float32Array => {
      const positions = new Float32Array(particleCount * 3);
      const lineLengths = [1, 0.72, 0.9, 0.62, 0.84, 0.76, 0.48, 0.92, 0.58, 0.8];

      for (let index = 0; index < particleCount; index++) {
        const offset = index * 3;
        const row = index % lineLengths.length;
        const column = Math.floor(index / lineLengths.length);
        const lineWidth = 5.6 * lineLengths[row];
        const xRatio = random(index + seed * 17 + 2);
        const yJitter = (random(index + seed * 29 + 4) - 0.5) * 0.055;

        positions[offset] = -2.8 + xRatio * lineWidth;
        positions[offset + 1] = 1.78 - row * 0.39 + yJitter;
        positions[offset + 2] =
          (random(index + seed * 41 + column) - 0.5) * 0.2;
      }

      return positions;
    };

    const createShapePositions = (
      segments: Segment[],
      seed: number
    ): Float32Array => {
      const positions = new Float32Array(particleCount * 3);
      const segmentCount = Math.max(1, segments.length);
      const pointsPerSegment = Math.ceil(particleCount / segmentCount);

      for (let index = 0; index < particleCount; index++) {
        const offset = index * 3;
        const segmentIndex = index % segmentCount;
        const pass = Math.floor(index / segmentCount);
        const segment = segments[segmentIndex];
        const progress = Math.min(
          1,
          (pass + random(index + seed * 13) * 0.28) /
            Math.max(1, pointsPerSegment - 1)
        );

        const jitter = (random(index + seed * 23) - 0.5) * 0.025;

        positions[offset] =
          segment[0] + (segment[2] - segment[0]) * progress + jitter;
        positions[offset + 1] =
          segment[1] + (segment[3] - segment[1]) * progress + jitter;
        positions[offset + 2] =
          (random(index + seed * 37) - 0.5) * 0.22;
      }

      return positions;
    };

    // 01 — Front-End: a browser frame, navigation, hero content and UI cards.
    const frontendSegments: Segment[] = [];
    addRect(frontendSegments, 0, 0, 6.5, 3.75);
    addLine(frontendSegments, -3.25, 1.37, 3.25, 1.37);
    addCircle(frontendSegments, -2.88, 1.62, 0.075, 12);
    addCircle(frontendSegments, -2.63, 1.62, 0.075, 12);
    addCircle(frontendSegments, -2.38, 1.62, 0.075, 12);
    addLine(frontendSegments, 1.55, 1.62, 2.85, 1.62);
    addLine(frontendSegments, -2.45, 0.75, 0.45, 0.75);
    addLine(frontendSegments, -2.45, 0.48, -0.15, 0.48);
    addLine(frontendSegments, -2.45, 0.21, 0.85, 0.21);
    addRect(frontendSegments, -1.82, -0.42, 1.28, 0.4);
    addRect(frontendSegments, -0.08, -0.42, 1.28, 0.4);
    addLine(frontendSegments, -2.45, -1.08, -1.25, -1.08);
    addLine(frontendSegments, -0.65, -1.08, 0.55, -1.08);
    addLine(frontendSegments, 1.2, -1.08, 2.45, -1.08);
    addRect(frontendSegments, 2.35, 0.2, 1.15, 0.36);
    addLine(frontendSegments, 1.83, -0.55, 2.82, -0.55);
    addLine(frontendSegments, 1.83, -0.78, 2.62, -0.78);
    addLine(frontendSegments, -2.45, -1.45, 2.45, -1.45);

    // 02 — Back-End: API hub linked to service and database nodes.
    const backendSegments: Segment[] = [];
    addRect(backendSegments, 0, 0, 1.65, 1.62);
    addLine(backendSegments, -0.62, 0.38, 0.62, 0.38);
    addLine(backendSegments, -0.62, 0.08, 0.62, 0.08);
    addLine(backendSegments, -0.62, -0.22, 0.38, -0.22);

    const backendNodes = [
      [-2.35, 1.45],
      [0, 1.75],
      [2.35, 1.45],
      [-2.55, -0.2],
      [2.55, -0.2],
      [-1.75, -1.55],
      [0, -1.72],
      [1.75, -1.55]
    ];

    backendNodes.forEach((node, index) => {
      const nodeX = node[0];
      const nodeY = node[1];
      addCircle(backendSegments, nodeX, nodeY, index % 2 === 0 ? 0.28 : 0.22, 16);

      const edgeX = Math.sign(nodeX) * 0.82;
      const edgeY = Math.sign(nodeY) * 0.72;
      addLine(backendSegments, edgeX, edgeY, nodeX, nodeY);
      addLine(
        backendSegments,
        nodeX + Math.sign(-nodeX) * 0.34,
        nodeY,
        nodeX + Math.sign(-nodeX) * 0.54,
        nodeY
      );
    });

    addLine(backendSegments, -1.55, 1.45, -1.55, 0.92);
    addLine(backendSegments, 1.55, 1.45, 1.55, 0.92);
    addLine(backendSegments, -1.75, -1.55, -1.75, -1.02);
    addLine(backendSegments, 1.75, -1.55, 1.75, -1.02);

    // 03 — Projects: three floating project cards with preview regions.
    const projectSegments: Segment[] = [];
    const projectCenters = [-2.12, 0, 2.12];

    projectCenters.forEach((center, index) => {
      addRect(projectSegments, center, 0, 1.78, 2.9);
      addRect(projectSegments, center, 0.58, 1.42, 1.18);
      addLine(projectSegments, center - 0.6, -0.38, center + 0.58, -0.38);
      addLine(projectSegments, center - 0.6, -0.62, center + 0.26, -0.62);
      addLine(projectSegments, center - 0.6, -0.95, center + 0.6, -0.95);
      addCircle(projectSegments, center - 0.62, 1.2, 0.045, 8);
      addCircle(projectSegments, center - 0.43, 1.2, 0.045, 8);

      if (index === 0) {
        addLine(projectSegments, center - 0.42, 0.62, center + 0.55, 0.62);
        addLine(projectSegments, center - 0.42, 0.32, center + 0.28, 0.32);
      } else if (index === 1) {
        addLine(projectSegments, center - 0.48, 0.68, center + 0.48, 0.68);
        addLine(projectSegments, center - 0.48, 0.38, center + 0.48, 0.38);
      } else {
        addLine(projectSegments, center - 0.52, 0.56, center + 0.52, 0.56);
        addLine(projectSegments, center - 0.52, 0.22, center + 0.12, 0.22);
      }
    });

    const scenes = [
      { sectionIndex: 1, baseZ: -12, phase: 0.4, target: createShapePositions(frontendSegments, 7) },
      { sectionIndex: 2, baseZ: -20, phase: 1.8, target: createShapePositions(backendSegments, 13) },
      { sectionIndex: 3, baseZ: -28, phase: 3.1, target: createShapePositions(projectSegments, 19) }
    ];

    scenes.forEach((sceneConfig, sceneIndex) => {
      const fromPositions = createCodePositions(sceneIndex + 5);
      const currentPositions = fromPositions.slice();

      const geometry = new THREE.BufferGeometry();
      const positionAttribute = new THREE.Float32BufferAttribute(
        currentPositions,
        3
      );
      positionAttribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('position', positionAttribute);

      const material = new THREE.PointsMaterial({
        color: sceneIndex === 1 ? 0x7dffc0 : 0x68ffad,
        size: 0.056,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        sizeAttenuation: true,
        toneMapped: false
      });

      const points = new THREE.Points(geometry, material);
      points.position.set(0, 0, sceneConfig.baseZ);
      points.renderOrder = 2;
      points.frustumCulled = false;
      this.scene!.add(points);

      this.codeMorphScenes.push({
        points,
        positionAttribute,
        material,
        fromPositions,
        toPositions: sceneConfig.target,
        sectionIndex: sceneConfig.sectionIndex,
        baseZ: sceneConfig.baseZ,
        phase: sceneConfig.phase
      });

      this.disposables.push(geometry, material);
    });

  }

  private animateCodeTransformations(): void {

    if (!this.codeMorphScenes.length) return;

    const clamp = (value: number): number =>
      Math.max(0, Math.min(1, value));

    const smoothStep = (value: number): number =>
      value * value * (3 - 2 * value);

    // The camera journey uses measured section anchors along a six-unit timeline.
    const journeyPosition = this.scrollProgress * 6;

    for (const morphScene of this.codeMorphScenes) {

      const morphProgress = smoothStep(clamp(
        (journeyPosition - (morphScene.sectionIndex - 0.76)) / 0.92
      ));

      const distance = Math.abs(
        journeyPosition - morphScene.sectionIndex
      );

      const visibility = clamp(1 - distance / 1.45);
      const pulse = 0.91 +
        Math.sin(this.backgroundTime * 1.25 + morphScene.phase) * 0.09;

      morphScene.material.opacity = visibility * 0.76 * pulse;
      morphScene.points.visible = visibility > 0.012;

      morphScene.points.position.y =
        Math.sin(this.backgroundTime * 0.38 + morphScene.phase) * 0.045;

      morphScene.points.position.x =
        Math.sin(this.backgroundTime * 0.29 + morphScene.phase) * 0.035;

      morphScene.points.rotation.y =
        Math.sin(this.backgroundTime * 0.32 + morphScene.phase) * 0.045 +
        (journeyPosition - morphScene.sectionIndex) * 0.008;

      morphScene.points.rotation.x =
        Math.cos(this.backgroundTime * 0.24 + morphScene.phase) * 0.018;

      const positions = morphScene.positionAttribute.array as Float32Array;
      const swirl = Math.sin(morphProgress * Math.PI) * 0.085;

      for (let index = 0; index < positions.length; index += 3) {
        const particleIndex = index / 3;
        const particlePhase =
          particleIndex * 0.137 + morphScene.phase;

        const drift =
          Math.sin(this.backgroundTime * 1.35 + particlePhase) *
          0.018 *
          visibility;

        positions[index] =
          morphScene.fromPositions[index] * (1 - morphProgress) +
          morphScene.toPositions[index] * morphProgress +
          Math.cos(particlePhase) * swirl;

        positions[index + 1] =
          morphScene.fromPositions[index + 1] * (1 - morphProgress) +
          morphScene.toPositions[index + 1] * morphProgress +
          Math.sin(particlePhase) * swirl +
          drift;

        positions[index + 2] =
          morphScene.fromPositions[index + 2] * (1 - morphProgress) +
          morphScene.toPositions[index + 2] * morphProgress +
          Math.cos(this.backgroundTime + particlePhase) * 0.022 * visibility;
      }

      morphScene.positionAttribute.needsUpdate = true;
    }
  }

  // ==========================================

  private drawTypingCode(
    stream: CodeTypingStream,
    visibleCharacters: number
  ): void {

    const context = stream.context;
    const canvas = stream.canvas;
    const writesFromRight = stream.side > 0;
    const textX = writesFromRight ? 878 : 82;
    const lineNumberX = writesFromRight ? 924 : 38;
    const railX = writesFromRight ? 934 : 24;

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = writesFromRight ? 'right' : 'left';
    context.textBaseline = 'middle';

    // Matching alignment makes the left and right code blocks type toward the center.
    context.shadowColor = 'rgba(72, 255, 150, 0.84)';
    context.shadowBlur = 10;
    context.fillStyle = 'rgba(143, 255, 190, 0.98)';
    context.font = '15px Consolas, monospace';
    context.fillText(
      'LIVE SOURCE  /  TYPESCRIPT',
      writesFromRight ? 926 : 34,
      30
    );

    context.fillStyle = 'rgba(93, 255, 158, 0.72)';
    context.fillRect(railX, 58, 2, 270);

    let remaining = visibleCharacters;

    stream.lines.forEach((line, index) => {

      const y = 82 + index * 43;
      const typedLength = Math.min(
        line.length,
        Math.max(0, remaining)
      );

      context.shadowBlur = 5;
      context.fillStyle = 'rgba(112, 255, 163, 0.78)';
      context.font = '16px Consolas, monospace';
      context.fillText(
        String(index + 1).padStart(2, '0'),
        lineNumberX,
        y
      );

      if (typedLength > 0) {

        context.fillStyle = index === 0
          ? 'rgba(202, 255, 218, 1)'
          : 'rgba(132, 255, 180, 0.99)';

        context.font = '22px Consolas, monospace';
        const typedText = line.slice(0, typedLength);
        context.fillText(typedText, textX, y);

        const isTypingThisLine =
          typedLength < line.length &&
          remaining <= line.length;

        if (isTypingThisLine) {
          const textWidth = context.measureText(typedText).width;
          const cursorX = writesFromRight
            ? textX - textWidth - 3
            : textX + textWidth + 3;

          context.globalAlpha = 0.72 + Math.sin(stream.elapsed * 8) * 0.28;
          context.fillRect(cursorX, y - 12, 2, 24);
          context.globalAlpha = 1;
        }
      }

      remaining -= line.length;
    });

    context.shadowBlur = 0;
    stream.texture.needsUpdate = true;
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

    // Morph code particles into each section's 3D visual as the camera travels.
    this.animateCodeTransformations();

    // Keep source snippets anchored at both sides; reveal them character by character.
    for (const stream of this.codeStreams) {

      stream.elapsed += deltaTime;

      const typingDuration =
        stream.totalCharacters / stream.typingSpeed;

      const cycleDuration = typingDuration + 4.2;
      const cycleTime = stream.elapsed % cycleDuration;
      const entryProgress = Math.min(1, cycleTime / 0.95);

      stream.sprite.position.x =
        stream.baseX +
        stream.side * (1 - entryProgress) * 0.48;

      stream.sprite.position.y =
        stream.baseY +
        Math.sin(this.backgroundTime * 0.48 + stream.phase) * 0.045;

      const visibleCharacters = Math.min(
        stream.totalCharacters,
        Math.floor(cycleTime * stream.typingSpeed)
      );

      if (visibleCharacters !== stream.lastVisibleCharacters) {
        this.drawTypingCode(stream, visibleCharacters);
        stream.lastVisibleCharacters = visibleCharacters;
      }

      stream.sprite.material.opacity =
        stream.baseOpacity *
        (0.97 + Math.sin(this.backgroundTime * 0.55 + stream.phase) * 0.03);
    }

    // Conveyor boxes.
    for (const box of this.conveyorBoxes) {
      box.position.z -= deltaTime * 1.15;
      if (box.position.z < -46) box.position.z = -34;
      box.rotation.y += deltaTime * 0.12;
    }

    // Robot arms.
    this.robotArms.forEach((arm, index) => {
      arm.rotation.z =
        Math.sin(this.backgroundTime * 0.6 + index) * 0.075;
    });

    // Ambient particles.
    if (
      this.backgroundParticles &&
      this.particlePositions &&
      this.particleBasePositions &&
      this.particlePhases &&
      this.particleSpeeds
    ) {

      const count = this.particlePhases.length;

      for (let i = 0; i < count; i++) {

        const offset = i * 3;
        const phase = this.particlePhases[i];
        const time = this.backgroundTime * this.particleSpeeds[i];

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
  // TYPOGRAPHIC PORTRAIT / CODE REVEAL
  // ==========================================

  private createCodePortraitOverlay(
    image: HTMLImageElement
  ): boolean {

    const portraitCard = image.closest<HTMLElement>('.portrait-card');
    if (!portraitCard) return false;

    const columns = 76;
    const rows = 96;
    const sampleCanvas = document.createElement('canvas');

    sampleCanvas.width = columns;
    sampleCanvas.height = rows;

    const sampleContext = sampleCanvas.getContext('2d', {
      willReadFrequently: true
    });

    if (!sampleContext) return false;

    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) return false;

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

      sampleContext.imageSmoothingEnabled = true;
      sampleContext.imageSmoothingQuality = 'high';
      sampleContext.drawImage(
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

      console.error('Unable to sample portrait image for code art.', error);
      return false;

    }

    let pixels: ImageData;

    try {
      pixels = sampleContext.getImageData(0, 0, columns, rows);
    } catch (error) {
      console.error('Unable to read portrait pixels.', error);
      return false;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 456;
    canvas.height = 576;
    canvas.className = 'code-portrait-overlay';
    canvas.setAttribute('aria-hidden', 'true');

    Object.assign(canvas.style, {
      position: 'absolute',
      inset: '0',
      zIndex: '3',
      display: 'block',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      mixBlendMode: 'screen',
      opacity: '1'
    });

    const context = canvas.getContext('2d');
    if (!context) return false;

    const cellWidth = canvas.width / columns;
    const cellHeight = canvas.height / rows;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    const glyphBank = [
      '0', '1', '{', '}', '<', '>', '/', ';',
      '=', '+', '*', 'A', 'S', 'Y', 'N', 'C',
      '(', ')', '[', ']', '=>', 'const'
    ];

    const random = (value: number): number => {
      const number = Math.sin(value * 127.1) * 43758.5453;
      return number - Math.floor(number);
    };

    this.portraitGlyphs = [];

    for (let row = 0; row < rows; row++) {

      for (let column = 0; column < columns; column++) {

        const pixelIndex = (row * columns + column) * 4;
        const red = pixels.data[pixelIndex];
        const green = pixels.data[pixelIndex + 1];
        const blue = pixels.data[pixelIndex + 2];
        const alpha = pixels.data[pixelIndex + 3];

        if (alpha < 18) continue;

        const brightness =
          (red * 0.28 + green * 0.58 + blue * 0.14) / 255;

        const seed = row * columns + column;
        const charIndex = Math.floor(
          random(seed + 17) * glyphBank.length
        );

        const x = (column + 0.5) * cellWidth;
        const y = (row + 0.5) * cellHeight;
        const vectorX = x - centerX;
        const vectorY = y - centerY;
        const angle = Math.atan2(vectorY, vectorX) +
          (random(seed + 53) - 0.5) * 0.48;

        const distanceFactor = 0.72 + random(seed + 83) * 0.55;
        const scatterDistance =
          Math.max(canvas.width, canvas.height) * distanceFactor;

        const color = brightness > 0.7
          ? '#d5ffe4'
          : brightness > 0.38
            ? '#75f5ad'
            : '#319a68';

        this.portraitGlyphs.push({
          char: glyphBank[charIndex],
          x,
          y,
          scatterX: Math.cos(angle) * scatterDistance,
          scatterY: Math.sin(angle) * scatterDistance,
          alpha: (0.48 + brightness * 0.42) * (alpha / 255),
          color,
          size: 6.6 + brightness * 0.8,
          phase: random(seed + 121) * Math.PI * 2
        });

      }

    }

    if (this.portraitGlyphs.length < 120) return false;

    portraitCard.classList.remove('code-portrait-revealed');
    portraitCard.classList.add('code-portrait-ready');
    portraitCard.appendChild(canvas);

    this.portraitElement = portraitCard;
    this.portraitCanvas = canvas;
    this.portraitContext = context;
    this.portraitReveal = 0;
    this.portraitRevealTarget = 0;
    this.portraitAnimating = false;

    portraitCard.addEventListener(
      'pointerenter',
      this.handlePortraitPointerEnter
    );
    portraitCard.addEventListener(
      'pointerleave',
      this.handlePortraitPointerLeave
    );
    portraitCard.addEventListener(
      'pointerdown',
      this.handlePortraitPointerDown
    );

    this.drawPortraitCode(0);

    console.log(
      'Created typographic portrait with ' +
      this.portraitGlyphs.length +
      ' code glyphs.'
    );

    return true;
  }

  private handlePortraitPointerEnter = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    this.setPortraitReveal(true);
  };

  private handlePortraitPointerLeave = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    this.setPortraitReveal(false);
  };

  private handlePortraitPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return;
    this.setPortraitReveal(this.portraitRevealTarget < 0.5);
  };

  private setPortraitReveal(revealed: boolean): void {

    this.portraitRevealTarget = revealed ? 1 : 0;
    this.portraitAnimating = true;

    this.portraitElement?.classList.toggle(
      'code-portrait-revealed',
      revealed
    );
  }

  private updatePortraitCode(deltaTime: number): void {

    if (!this.portraitAnimating || !this.portraitContext) return;

    const smoothing = 1 - Math.exp(-9.5 * deltaTime);
    this.portraitReveal +=
      (this.portraitRevealTarget - this.portraitReveal) * smoothing;

    if (Math.abs(this.portraitRevealTarget - this.portraitReveal) < 0.0015) {
      this.portraitReveal = this.portraitRevealTarget;
      this.portraitAnimating = false;
    }

    this.drawPortraitCode(this.portraitReveal);
  }

  private drawPortraitCode(progress: number): void {

    const context = this.portraitContext;
    const canvas = this.portraitCanvas;
    if (!context || !canvas) return;

    const eased = progress * progress * (3 - 2 * progress);

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.shadowColor = 'rgba(93, 255, 169, 0.78)';
    context.shadowBlur = progress < 0.4 ? 2.2 : 0.4;

    for (const glyph of this.portraitGlyphs) {

      const alpha = glyph.alpha * (1 - eased);
      if (alpha < 0.008) continue;

      const drift = Math.sin(
        this.backgroundTime * 5.5 + glyph.phase
      ) * 2.4 * eased;

      context.globalAlpha = alpha;
      context.fillStyle = glyph.color;
      context.font = glyph.size + 'px Consolas, monospace';

      context.fillText(
        glyph.char,
        glyph.x + glyph.scatterX * eased + drift,
        glyph.y + glyph.scatterY * eased
      );
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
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

    // Keep rendering lighter on phones and tablets while retaining desktop detail.
    const pixelRatioLimit =
      width <= 760 ? 1 :
      width <= 1100 ? 1.15 : 1.35;

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, pixelRatioLimit)
    );

    this.renderer.setSize(
      width,
      height,
      false
    );

    // Keep the particle-built interfaces inside the camera frame on narrow screens.
    const aspect = width / height;
    const morphWidthScale = Math.max(
      0.34,
      Math.min(1, (aspect / (16 / 9)) * 1.32)
    );

    this.codeMorphScenes.forEach(morphScene => {
      morphScene.points.scale.x = morphWidthScale;
    });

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

    this.updatePortraitCode(deltaTime);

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

      cancelAnimationFrame(
        this.animationId
      );

    }

    if (this.portraitElement) {

      this.portraitElement.removeEventListener(
        'pointerenter',
        this.handlePortraitPointerEnter
      );
      this.portraitElement.removeEventListener(
        'pointerleave',
        this.handlePortraitPointerLeave
      );
      this.portraitElement.removeEventListener(
        'pointerdown',
        this.handlePortraitPointerDown
      );

      this.portraitElement.classList.remove(
        'code-portrait-ready',
        'code-portrait-revealed'
      );
    }

    this.portraitCanvas?.remove();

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

    this.portraitCanvas = undefined;
    this.portraitContext = undefined;
    this.portraitGlyphs = [];
    this.portraitReveal = 0;
    this.portraitRevealTarget = 0;
    this.portraitAnimating = false;

    this.codeStreams = [];
    this.codeMorphScenes = [];
    this.conveyorBoxes = [];
    this.robotArms = [];

    this.backgroundParticles = undefined;

    this.particlePositions = undefined;
    this.particleBasePositions = undefined;
    this.particlePhases = undefined;
    this.particleSpeeds = undefined;

    this.portraitElement = undefined;
    this.heroVisual = undefined;

    this.scrollProgress = 0;
    this.backgroundTime = 0;
    this.lastFrameTime = 0;

  }

}
