import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Chess } from 'chess.js';
import { pickBotMove } from './chessBot.js';
import {
  createAnimusEnvironment,
  createAnimusComposer,
  updateAnimusEnvironment,
} from './animusEnvironment.js';

const FILES = 'abcdefgh';
const SQUARE_SIZE = 1;
const BOARD_ORIGIN = (8 * SQUARE_SIZE) / 2 - SQUARE_SIZE / 2; // 3.5

const LIGHT_SQ = 0xc9b896;
const DARK_SQ = 0x6b5344;
const FRAME = 0x2a2218;
const HIGHLIGHT_SELECT = 0xf4d35e;
const HIGHLIGHT_MOVE = 0x5cb88a;
const HIGHLIGHT_LAST = 0x5a7a9a;
const WHITE_PIECE = 0xf2ebe0;
const BLACK_PIECE = 0x222428;
const WHITE_OUTLINE = 0x2a3038;
const BLACK_OUTLINE = 0xd0d0d0;
const PIECE_OUTLINE_SCALE = 1.065;

export class Chess3DGame {
  constructor(canvas, { statusEl, promotionEl, hintEl, menuEl, newGameBtn }) {
    this.canvas = canvas;
    this.statusEl = statusEl;
    this.promotionEl = promotionEl;
    this.hintEl = hintEl;
    this.menuEl = menuEl;
    this.newGameBtn = newGameBtn;

    this.chess = new Chess();
    this.mode = null;
    this.humanColor = 'w';
    this.difficulty = 'medium';
    this.botThinking = false;
    this.gameStarted = false;

    this.selectedSquare = null;
    this.legalMoves = [];
    this.pendingMove = null;
    this.animations = [];
    this.pieceMeshes = new Map();
    this.meshCache = new Map();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pickables = [];
    this.pointerDown = null;

    this.initScene();
    this.buildBoard();
    this.syncPieces();
    this.updateStatus();
    this.bindEvents();
    this.animate();
  }

  startGame({ mode, humanColor = 'w', difficulty = 'medium' }) {
    this.mode = mode;
    this.humanColor = humanColor;
    this.difficulty = difficulty;
    this.botThinking = false;
    this.gameStarted = true;
    this.pendingMove = null;
    this.hidePromotion();

    this.chess.reset();
    this.deselect();
    this.clearHighlights();
    this.lastMoveGroup.clear();
    this.syncPieces();
    this.updateStatus();

    this.menuEl.classList.add('hidden');
    this.newGameBtn.classList.remove('hidden');

    if (this.mode === 'bot' && this.chess.turn() !== this.humanColor) {
      this.scheduleBotMove();
    }
  }

  openMenu() {
    this.gameStarted = false;
    this.botThinking = false;
    this.deselect();
    this.hidePromotion();
    this.menuEl.classList.remove('hidden');
    this.newGameBtn.classList.add('hidden');
    this.statusEl.textContent = 'Choose a mode';
    this.statusEl.classList.remove('check', 'over');
  }

  isHumanTurn() {
    if (this.mode === 'friend') return true;
    return this.chess.turn() === this.humanColor;
  }

  canInteract() {
    return (
      this.gameStarted &&
      !this.botThinking &&
      !this.pendingMove &&
      !this.chess.isGameOver() &&
      this.isHumanTurn() &&
      this.animations.length === 0
    );
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.clock = new THREE.Clock();

    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      100,
    );
    this.camera.position.set(6, 9, 10);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    const { pulseables } = createAnimusEnvironment(this.scene);
    this.animusPulseables = pulseables;

    this.composer = createAnimusComposer(
      this.renderer,
      this.scene,
      this.camera,
    );

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI / 2.05;
    this.controls.target.set(0, 0, 0);

    const ambient = new THREE.AmbientLight(0xf0f2f6, 0.72);
    this.scene.add(ambient);

    const key = new THREE.DirectionalLight(0xffffff, 1.05);
    key.position.set(8, 14, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 40;
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    key.shadow.bias = -0.0002;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xe4e4e4, 0.45);
    fill.position.set(-6, 8, -4);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffffff, 0.25);
    rim.position.set(0, 4, -10);
    this.scene.add(rim);

    this.boardGroup = new THREE.Group();
    this.piecesGroup = new THREE.Group();
    this.highlightsGroup = new THREE.Group();
    this.lastMoveGroup = new THREE.Group();

    this.scene.add(this.boardGroup);
    this.scene.add(this.piecesGroup);
    this.scene.add(this.highlightsGroup);
    this.scene.add(this.lastMoveGroup);
  }

  buildBoard() {
    const squareGeo = new THREE.BoxGeometry(
      SQUARE_SIZE * 0.98,
      0.22,
      SQUARE_SIZE * 0.98,
    );

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const light = (file + rank) % 2 === 0;
        const mat = new THREE.MeshStandardMaterial({
          color: light ? LIGHT_SQ : DARK_SQ,
          roughness: 0.75,
          metalness: 0.05,
        });
        const mesh = new THREE.Mesh(squareGeo, mat);
        mesh.position.set(this.fileX(file), 0.11, this.rankZ(rank));
        mesh.receiveShadow = true;
        mesh.userData.square = FILES[file] + (rank + 1);
        this.boardGroup.add(mesh);
        this.pickables.push(mesh);
      }
    }

    const frameMat = new THREE.MeshStandardMaterial({
      color: FRAME,
      roughness: 0.65,
      metalness: 0.1,
    });
    const frameH = 0.35;
    const outer = 8.6;
    const frames = [
      [0, frameH / 2, -outer / 2, outer, frameH, 0.5],
      [0, frameH / 2, outer / 2, outer, frameH, 0.5],
      [-outer / 2, frameH / 2, 0, 0.5, frameH, outer],
      [outer / 2, frameH / 2, 0, 0.5, frameH, outer],
    ];
    for (const [x, y, z, w, h, d] of frames) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
      f.position.set(x, y, z);
      f.castShadow = true;
      f.receiveShadow = true;
      this.boardGroup.add(f);
    }
  }

  fileX(file) {
    return file * SQUARE_SIZE - BOARD_ORIGIN;
  }

  rankZ(rank) {
    return rank * SQUARE_SIZE - BOARD_ORIGIN;
  }

  squareToWorld(square) {
    const file = FILES.indexOf(square[0]);
    const rank = parseInt(square[1], 10) - 1;
    return new THREE.Vector3(this.fileX(file), 0.22, this.rankZ(rank));
  }

  parseSquare(square) {
    return {
      file: FILES.indexOf(square[0]),
      rank: parseInt(square[1], 10) - 1,
    };
  }

  createPieceMesh(type, color) {
    const key = `${color}${type}`;
    if (this.meshCache.has(key)) {
      return this.meshCache.get(key).clone();
    }

    const group = new THREE.Group();
    const pieceColor = color === 'w' ? WHITE_PIECE : BLACK_PIECE;
    const mat = new THREE.MeshStandardMaterial({
      color: pieceColor,
      roughness: 0.35,
      metalness: 0.15,
    });
    const accent = new THREE.MeshStandardMaterial({
      color: color === 'w' ? 0xd4c4a8 : 0x3a3632,
      roughness: 0.5,
      metalness: 0.2,
    });

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.12, 24),
      mat,
    );
    base.position.y = 0.06;
    base.castShadow = true;
    group.add(base);

    const add = (mesh, y = 0.12) => {
      mesh.position.y = y;
      mesh.castShadow = true;
      group.add(mesh);
    };

    switch (type) {
      case 'p': {
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 20, 16),
          mat,
        );
        add(body, 0.28);
        break;
      }
      case 'r': {
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.26, 0.35, 16),
          mat,
        );
        add(stem, 0.3);
        const top = new THREE.Mesh(
          new THREE.BoxGeometry(0.52, 0.18, 0.52),
          mat,
        );
        add(top, 0.58);
        for (const [dx, dz] of [
          [-0.18, -0.18],
          [0.18, -0.18],
          [-0.18, 0.18],
          [0.18, 0.18],
        ]) {
          const cren = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.14, 0.14),
            mat,
          );
          cren.position.set(dx, 0.72, dz);
          cren.castShadow = true;
          group.add(cren);
        }
        break;
      }
      case 'n': {
        const neck = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.22, 0.25, 12),
          mat,
        );
        add(neck, 0.32);
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.32, 0.5),
          mat,
        );
        head.position.set(0.08, 0.55, 0.1);
        head.rotation.y = -0.35;
        head.castShadow = true;
        group.add(head);
        const snout = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.14, 0.22),
          mat,
        );
        snout.position.set(0.22, 0.48, 0.32);
        snout.rotation.y = -0.35;
        snout.castShadow = true;
        group.add(snout);
        break;
      }
      case 'b': {
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.24, 0.4, 16),
          mat,
        );
        add(stem, 0.35);
        const head = new THREE.Mesh(
          new THREE.ConeGeometry(0.26, 0.45, 20),
          mat,
        );
        add(head, 0.72);
        const slot = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.35, 0.3),
          accent,
        );
        slot.position.set(0, 0.68, 0);
        slot.castShadow = true;
        group.add(slot);
        break;
      }
      case 'q': {
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.24, 0.38, 16),
          mat,
        );
        add(stem, 0.34);
        const crown = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 20, 16),
          mat,
        );
        add(crown, 0.68);
        for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
          const ball = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 12, 10),
            mat,
          );
          ball.position.set(Math.cos(a) * 0.22, 0.92, Math.sin(a) * 0.22);
          ball.castShadow = true;
          group.add(ball);
        }
        break;
      }
      case 'k': {
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.26, 0.42, 16),
          mat,
        );
        add(stem, 0.36);
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.24, 0.28, 16),
          mat,
        );
        add(body, 0.68);
        const crossV = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.28, 0.08),
          accent,
        );
        crossV.position.set(0, 0.98, 0);
        crossV.castShadow = true;
        group.add(crossV);
        const crossH = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.08, 0.08),
          accent,
        );
        crossH.position.set(0, 1.02, 0);
        crossH.castShadow = true;
        group.add(crossH);
        break;
      }
      default:
        break;
    }

    group.traverse((o) => {
      if (o.isMesh && !o.userData.isOutline) o.castShadow = true;
    });

    this.addPieceOutlines(group, color === 'w' ? WHITE_OUTLINE : BLACK_OUTLINE);

    this.meshCache.set(key, group);
    return group.clone();
  }

  addPieceOutlines(group, outlineColor) {
    const outlineMat = new THREE.MeshBasicMaterial({
      color: outlineColor,
      side: THREE.BackSide,
      depthWrite: false,
    });

    const meshes = [];
    group.traverse((obj) => {
      if (obj.isMesh && !obj.userData.isOutline) meshes.push(obj);
    });

    for (const mesh of meshes) {
      const outline = new THREE.Mesh(mesh.geometry, outlineMat);
      outline.userData.isOutline = true;
      outline.position.copy(mesh.position);
      outline.rotation.copy(mesh.rotation);
      outline.scale.copy(mesh.scale).multiplyScalar(PIECE_OUTLINE_SCALE);
      outline.castShadow = false;
      outline.receiveShadow = false;
      group.add(outline);
    }
  }

  syncPieces() {
    const board = this.chess.board();
    const occupied = new Set();

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const piece = board[7 - rank][file];
        const square = FILES[file] + (rank + 1);
        if (!piece) continue;

        occupied.add(square);
        const pos = this.squareToWorld(square);
        let mesh = this.pieceMeshes.get(square);

        if (!mesh) {
          mesh = this.createPieceMesh(piece.type, piece.color);
          mesh.userData.square = square;
          mesh.userData.type = piece.type;
          mesh.userData.color = piece.color;
          this.piecesGroup.add(mesh);
          this.pieceMeshes.set(square, mesh);
          this.pickables.push(mesh);
        } else if (
          mesh.userData.type !== piece.type ||
          mesh.userData.color !== piece.color
        ) {
          this.piecesGroup.remove(mesh);
          this.pickables = this.pickables.filter((p) => p !== mesh);
          mesh = this.createPieceMesh(piece.type, piece.color);
          mesh.userData.square = square;
          mesh.userData.type = piece.type;
          mesh.userData.color = piece.color;
          this.piecesGroup.add(mesh);
          this.pieceMeshes.set(square, mesh);
          this.pickables.push(mesh);
        }

        if (!this.isAnimatingSquare(square)) {
          mesh.position.copy(pos);
        }
        mesh.userData.square = square;
      }
    }

    for (const [square, mesh] of this.pieceMeshes) {
      if (!occupied.has(square)) {
        this.piecesGroup.remove(mesh);
        this.pieceMeshes.delete(square);
        this.pickables = this.pickables.filter((p) => p !== mesh);
      }
    }
  }

  isAnimatingSquare(square) {
    return this.animations.some((a) => a.square === square);
  }

  clearHighlights() {
    this.highlightsGroup.clear();
    this.lastMoveGroup.clear();
  }

  showSelection(square) {
    this.clearHighlights();
    this.addSquareRing(square, HIGHLIGHT_SELECT, 0.42);
    for (const move of this.legalMoves) {
      this.addMoveDot(move.to, move.captured ? 0.36 : 0.28);
    }
  }

  showLastMove(from, to) {
    this.lastMoveGroup.clear();
    this.addSquareOverlay(from, HIGHLIGHT_LAST, 0.2);
    this.addSquareOverlay(to, HIGHLIGHT_LAST, 0.28);
  }

  addSquareRing(square, color, opacity) {
    const { file, rank } = this.parseSquare(square);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.fileX(file), 0.24, this.rankZ(rank));
    this.highlightsGroup.add(ring);
  }

  addSquareOverlay(square, color, opacity) {
    const { file, rank } = this.parseSquare(square);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(SQUARE_SIZE * 0.92, SQUARE_SIZE * 0.92),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(this.fileX(file), 0.23, this.rankZ(rank));
    this.lastMoveGroup.add(plane);
  }

  addMoveDot(square, radius) {
    const { file, rank } = this.parseSquare(square);
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24),
      new THREE.MeshBasicMaterial({
        color: HIGHLIGHT_MOVE,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(this.fileX(file), 0.24, this.rankZ(rank));
    this.highlightsGroup.add(dot);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.onResize());
    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));

    this.promotionEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const piece = btn.dataset.piece;
        if (this.pendingMove && piece) {
          this.completeMove(this.pendingMove.from, this.pendingMove.to, piece);
        }
        this.hidePromotion();
      });
    });
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  onPointerDown(event) {
    if (event.button !== 0) return;
    this.pointerDown = { x: event.clientX, y: event.clientY };
  }

  onPointerUp(event) {
    if (event.button !== 0 || !this.pointerDown) return;
    const dx = event.clientX - this.pointerDown.x;
    const dy = event.clientY - this.pointerDown.y;
    this.pointerDown = null;
    if (dx * dx + dy * dy > 36) return;

    if (!this.canInteract()) return;

    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, true);

    if (!hits.length) {
      this.deselect();
      return;
    }

    let square = null;
    let pieceMesh = null;

    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData?.square) {
          if (obj.userData.type) pieceMesh = obj;
          else square = obj.userData.square;
          break;
        }
        obj = obj.parent;
      }
      if (pieceMesh) break;
    }

    if (!pieceMesh) {
      let obj = hits[0].object;
      while (obj && !obj.userData?.square) obj = obj.parent;
      square = obj?.userData?.square ?? square;
    } else {
      let root = pieceMesh;
      while (root.parent && root.parent !== this.piecesGroup) root = root.parent;
      pieceMesh = root;
      square = pieceMesh.userData.square;
    }

    if (!square) return;

    const turn = this.chess.turn();
    const boardPiece = this.chess.get(square);

    if (this.selectedSquare) {
      const move = this.legalMoves.find((m) => m.to === square);
      if (move) {
        if (move.promotion) {
          this.pendingMove = { from: move.from, to: move.to };
          this.showPromotion();
          return;
        }
        this.executeMove(move.from, move.to);
        return;
      }
    }

    if (boardPiece && boardPiece.color === turn && this.isHumanTurn()) {
      this.selectSquare(square);
    } else {
      this.deselect();
    }
  }

  scheduleBotMove() {
    if (
      this.mode !== 'bot' ||
      this.chess.isGameOver() ||
      this.chess.turn() === this.humanColor
    ) {
      return;
    }

    this.botThinking = true;
    this.deselect();
    this.updateStatus();

    const delay = 400 + Math.random() * 250;
    setTimeout(() => {
      if (!this.gameStarted || this.mode !== 'bot') return;

      const move = pickBotMove(this.chess, this.difficulty);
      this.botThinking = false;

      if (move) {
        const promotion = move.promotion ? 'q' : undefined;
        this.executeMove(move.from, move.to, promotion);
      } else {
        this.updateStatus();
      }
    }, delay);
  }

  afterMoveFinished() {
    if (!this.gameStarted || this.chess.isGameOver()) return;
    if (this.mode === 'bot' && this.chess.turn() !== this.humanColor) {
      this.scheduleBotMove();
    }
  }

  selectSquare(square) {
    this.selectedSquare = square;
    this.legalMoves = this.chess.moves({ square, verbose: true });
    this.showSelection(square);
  }

  deselect() {
    this.selectedSquare = null;
    this.legalMoves = [];
    this.clearHighlights();
  }

  showPromotion() {
    this.promotionEl.classList.remove('hidden');
    this.promotionEl.setAttribute('aria-hidden', 'false');
  }

  hidePromotion() {
    this.promotionEl.classList.add('hidden');
    this.promotionEl.setAttribute('aria-hidden', 'true');
    this.pendingMove = null;
  }

  executeMove(from, to, promotion) {
    const move = this.chess.move({ from, to, promotion });
    if (!move) return;

    this.deselect();
    this.animateMove(move);
    this.showLastMove(move.from, move.to);
    this.updateStatus();

    if (this.chess.isGameOver()) return;
  }

  completeMove(from, to, promotion) {
    this.executeMove(from, to, promotion);
  }

  animateMove(move) {
    const fromMesh = this.pieceMeshes.get(move.from);
    if (!fromMesh) {
      this.syncPieces();
      this.afterMoveFinished();
      return;
    }

    const capturedMesh = this.pieceMeshes.get(move.to);
    if (capturedMesh) {
      this.piecesGroup.remove(capturedMesh);
      this.pieceMeshes.delete(move.to);
      this.pickables = this.pickables.filter((p) => p !== capturedMesh);
    }

    this.pieceMeshes.delete(move.from);
    this.pieceMeshes.set(move.to, fromMesh);
    fromMesh.userData.square = move.to;

    const target = this.squareToWorld(move.to);
    const startY = fromMesh.position.y;
    const duration = 0.38;
    const start = performance.now();

    const anim = {
      square: move.to,
      update: (now) => {
        const t = Math.min((now - start) / (duration * 1000), 1);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const fromPos = this.squareToWorld(move.from);
        fromMesh.position.lerpVectors(fromPos, target, ease);
        fromMesh.position.y = startY + Math.sin(t * Math.PI) * 0.45;
        if (t >= 1) {
          fromMesh.position.copy(target);
          this.animations = this.animations.filter((a) => a !== anim);
          this.syncPieces();
          if (this.animations.length === 0) {
            this.afterMoveFinished();
          }
        }
      },
    };
    this.animations.push(anim);
  }

  updateStatus() {
    this.statusEl.classList.remove('check', 'over');

    if (!this.gameStarted) {
      this.statusEl.textContent = 'Choose a mode';
      return;
    }

    if (this.botThinking) {
      this.statusEl.textContent = 'Bot is thinking…';
      return;
    }

    const turn = this.chess.turn() === 'w' ? 'White' : 'Black';
    let text;

    if (this.mode === 'bot') {
      const you = this.humanColor === 'w' ? 'White' : 'Black';
      text =
        this.chess.turn() === this.humanColor
          ? `Your turn (${you})`
          : 'Bot\'s turn';
    } else {
      text = `${turn} to move`;
    }

    if (this.chess.isCheckmate()) {
      const winner = this.chess.turn() === 'w' ? 'Black' : 'White';
      if (this.mode === 'bot') {
        const youWin =
          (winner === 'White' && this.humanColor === 'w') ||
          (winner === 'Black' && this.humanColor === 'b');
        text = youWin ? 'Checkmate — you win!' : 'Checkmate — bot wins';
      } else {
        text = `Checkmate — ${winner} wins`;
      }
      this.statusEl.classList.add('over');
    } else if (this.chess.isStalemate()) {
      text = 'Stalemate — draw';
      this.statusEl.classList.add('over');
    } else if (this.chess.isDraw()) {
      text = 'Draw';
      this.statusEl.classList.add('over');
    } else if (this.chess.isCheck()) {
      if (this.mode === 'bot' && this.chess.turn() === this.humanColor) {
        text = 'Your turn — you\'re in check!';
      } else if (this.mode === 'bot') {
        text = 'Bot is in check';
      } else {
        text = `${turn} to move — check!`;
      }
      this.statusEl.classList.add('check');
    }

    this.statusEl.textContent = text;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const now = performance.now();
    const elapsed = this.clock.getElapsedTime() * 1000;
    for (const anim of this.animations) anim.update(now);
    updateAnimusEnvironment(this.animusPulseables, elapsed);
    this.controls.update();
    this.composer.render();
  }
}
