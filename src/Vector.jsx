import { useEffect, useRef } from "react";

export default function Vector() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    // Palette — every maroon shade used anywhere in the game
    const PALETTE = {
      white: "#fdfbfb",
      bgTint: "#f5eeee",
      m950: "#200404",
      m900: "#340707",
      m800: "#4a0a0a",
      m700: "#630f0f",
      m600: "#7d1414",
      m500: "#971b1b",
      m400: "#b12626",
      m300: "#c93a37",
      glow: "rgba(150, 20, 26, 0.55)",
    };

    // Canvas setup — logical (CSS) pixel space, DPR-scaled
    let W = 0,
      H = 0,
      DPR = 1;

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2.5);
      W = canvas.clientWidth || window.innerWidth;
      H = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(W * DPR);
      canvas.height = Math.floor(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    window.addEventListener("resize", resize);
    resize();

    // Helpers
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const lerp = (a, b, t) => a + (b - a) * t;

    function drawPoly(ctx, pts, fill) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function hexToRgba(hex, alpha) {
      const n = parseInt(hex.slice(1), 16);
      const r = (n >> 16) & 255,
        g = (n >> 8) & 255,
        b = n & 255;
      return `rgba(${r},${g},${b},${alpha})`;
    }

    // PLAYER — faceted triangular spacecraft
    class Player {
      constructor() {
        this.reset();
      }

      reset() {
        this.x = 0; // set relative to W each frame in Game.reset
        this.y = H * 0.42;
        this.vy = 0;
        this.angle = 0;
        this.len = clamp(W * 0.075, 34, 58);
        this.hw = this.len * 0.46; // half-height of the hull
        this.radius = this.len * 0.42; // collision radius (generous & fair)
        this.flapPulse = 0; // 0..1, drives a brief scale/brightness kick
      }

      flap() {
        this.vy = -this.flapVelocity;
        this.flapPulse = 1;
      }

      update(dt, gravity, flapVelocity) {
        this.flapVelocity = flapVelocity;
        this.vy += gravity * dt;
        this.y += this.vy * dt;

        // target tilt derived from vertical velocity: nose up on flap,
        // nose down while falling
        const targetAngle = clamp(this.vy / 900, -0.6, 1.1);
        this.angle = lerp(this.angle, targetAngle, 1 - Math.pow(0.001, dt));

        this.flapPulse = Math.max(0, this.flapPulse - dt * 3.2);
      }

      draw(ctx) {
        const s = 1 + this.flapPulse * 0.12;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.scale(s, s);

        const len = this.len;
        const hw = this.hw;

        ctx.shadowColor = PALETTE.glow;
        ctx.shadowBlur = 22 + this.flapPulse * 14;

        // hull — main triangle (nose points right, direction of travel)
        drawPoly(
          ctx,
          [
            [len * 0.62, 0],
            [-len * 0.5, -hw],
            [-len * 0.12, 0],
          ],
          PALETTE.m600
        );

        // upper facet — darker
        drawPoly(
          ctx,
          [
            [len * 0.62, 0],
            [-len * 0.5, -hw],
            [len * 0.05, -hw * 0.32],
          ],
          PALETTE.m900
        );

        // lower facet — brighter
        drawPoly(
          ctx,
          [
            [len * 0.62, 0],
            [-len * 0.12, 0],
            [-len * 0.5, hw],
          ],
          PALETTE.m400
        );

        // lower hull triangle
        drawPoly(
          ctx,
          [
            [-len * 0.5, hw],
            [-len * 0.12, 0],
            [len * 0.62, 0],
          ],
          PALETTE.m700
        );

        // rear stabilizer fins, thin bright accents
        drawPoly(
          ctx,
          [
            [-len * 0.5, -hw],
            [-len * 0.92, -hw * 1.35],
            [-len * 0.3, -hw * 0.28],
          ],
          PALETTE.m800
        );
        drawPoly(
          ctx,
          [
            [-len * 0.5, hw],
            [-len * 0.92, hw * 1.35],
            [-len * 0.3, hw * 0.28],
          ],
          PALETTE.m600
        );

        // seam lines, echoing the logo's thin white facet gaps
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(253,251,251,0.85)";
        ctx.lineWidth = Math.max(1.2, len * 0.028);
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(len * 0.62, 0);
        ctx.lineTo(-len * 0.12, 0);
        ctx.moveTo(len * 0.62, 0);
        ctx.lineTo(len * 0.05, -hw * 0.32);
        ctx.moveTo(-len * 0.5, -hw);
        ctx.lineTo(-len * 0.12, 0);
        ctx.lineTo(-len * 0.5, hw);
        ctx.stroke();

        ctx.restore();
      }
    }

    // PARTICLE — small triangular burst on flap
    class Particle {
      constructor(x, y) {
        const a = rand(0, Math.PI * 2);
        const speed = rand(60, 220);
        this.x = x;
        this.y = y;
        this.vx = Math.cos(a) * speed - 40; // slight leftward bias (trail)
        this.vy = Math.sin(a) * speed;
        this.size = rand(3, 8);
        this.life = 1;
        this.decay = rand(1.4, 2.4);
        this.spin = rand(-6, 6);
        this.angle = rand(0, Math.PI * 2);
        this.color = [PALETTE.m300, PALETTE.m400, PALETTE.m600, PALETTE.white][
          Math.floor(rand(0, 4))
        ];
      }
      update(dt) {
        this.vy += 500 * dt;
        this.vx *= 0.98;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.angle += this.spin * dt;
        this.life -= this.decay * dt;
      }
      draw(ctx) {
        if (this.life <= 0) return;
        ctx.save();
        ctx.globalAlpha = clamp(this.life, 0, 1);
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        const s = this.size;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.86, s * 0.6);
        ctx.lineTo(-s * 0.86, s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // OBSTACLE — crystalline pillar pair with a jagged inner edge
    class Obstacle {
      constructor(x, gapY, gapH, width) {
        this.x = x;
        this.width = width;
        this.gapY = gapY;
        this.gapH = gapH;
        this.passed = false;

        // deterministic-per-instance jagged tooth pattern
        this.teeth = 5;
        this.jitter = [];
        for (let i = 0; i <= this.teeth; i++) {
          this.jitter.push(rand(0.35, 1));
        }
      }

      update(dt, speed) {
        this.x -= speed * dt;
      }

      offscreen() {
        return this.x + this.width < -20;
      }

      // top pillar spans y:[0, gapY], bottom pillar spans y:[gapY+gapH, H]
      drawPillar(ctx, x, width, yTop, yBottom, facingDown) {
        const h = yBottom - yTop;
        if (h <= 0) return;

        const grad = ctx.createLinearGradient(x, 0, x + width, 0);
        grad.addColorStop(0, PALETTE.m800);
        grad.addColorStop(0.5, PALETTE.m500);
        grad.addColorStop(1, PALETTE.m900);

        ctx.save();
        ctx.shadowColor = PALETTE.glow;
        ctx.shadowBlur = 20;

        // build jagged silhouette — straight on the outer/screen edge,
        // zigzag spikes on the inner edge that faces the gap
        const teeth = this.teeth;
        const toothH = clamp(width * 0.32, 10, 34);
        const path = [];

        if (facingDown) {
          // top pillar: jagged edge is the BOTTOM edge (facing down into gap)
          path.push([x, yTop]);
          path.push([x + width, yTop]);
          path.push([x + width, yBottom - toothH * 0.4]);
          for (let i = teeth; i >= 0; i--) {
            const tx = x + (width * i) / teeth;
            const ty =
              i % 2 === 0 ? yBottom : yBottom - toothH * this.jitter[i];
            path.push([tx, ty]);
          }
          path.push([x, yBottom - toothH * 0.4]);
        } else {
          // bottom pillar: jagged edge is the TOP edge (facing up into gap)
          path.push([x, yBottom]);
          path.push([x, yTop + toothH * 0.4]);
          for (let i = 0; i <= teeth; i++) {
            const tx = x + (width * i) / teeth;
            const ty = i % 2 === 0 ? yTop : yTop + toothH * this.jitter[i];
            path.push([tx, ty]);
          }
          path.push([x + width, yTop + toothH * 0.4]);
          path.push([x + width, yBottom]);
        }

        ctx.beginPath();
        ctx.moveTo(path[0][0], path[0][1]);
        for (let i = 1; i < path.length; i++) ctx.lineTo(path[i][0], path[i][1]);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // faceted internal divisions — thin diagonal seams for a
        // crystalline, cut-gem feel
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(253,251,251,0.35)";
        ctx.lineWidth = 1.4;
        const divisions = 3;
        ctx.beginPath();
        for (let i = 1; i < divisions; i++) {
          const dx = x + (width * i) / divisions;
          ctx.moveTo(dx, yTop);
          ctx.lineTo(dx, yBottom);
        }
        ctx.stroke();

        // bright seam along the jagged tooth edge
        ctx.strokeStyle = "rgba(253,251,251,0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        const teethStart = facingDown ? 3 : 1;
        const teethEnd = facingDown ? path.length - 1 : path.length - 2;
        ctx.moveTo(path[teethStart][0], path[teethStart][1]);
        for (let i = teethStart + 1; i < teethEnd; i++)
          ctx.lineTo(path[i][0], path[i][1]);
        ctx.stroke();

        ctx.restore();
      }

      draw(ctx) {
        this.drawPillar(ctx, this.x, this.width, 0, this.gapY, true);
        this.drawPillar(ctx, this.x, this.width, this.gapY + this.gapH, H, false);
      }
    }

    // BACKGROUND — subtle animated duotone + drifting blooms
    class Background {
      constructor() {
        this.t = 0;
        this.blooms = [
          { rx: 0.18, ry: 0.22, r: 0.42, speed: 0.05, phase: 0, color: PALETTE.m500 },
          { rx: 0.85, ry: 0.78, r: 0.36, speed: 0.037, phase: 2.1, color: PALETTE.m700 },
          { rx: 0.7, ry: 0.15, r: 0.24, speed: 0.061, phase: 4.4, color: PALETTE.m400 },
        ];
      }
      update(dt) {
        this.t += dt;
      }
      draw(ctx) {
        // base duotone wash — slowly shifting radial gradient
        const shift = Math.sin(this.t * 0.08) * 0.06;
        const g = ctx.createRadialGradient(
          W * (0.5 + shift),
          H * 0.4,
          0,
          W * (0.5 + shift),
          H * 0.4,
          Math.max(W, H) * 0.85
        );
        g.addColorStop(0, PALETTE.white);
        g.addColorStop(0.75, PALETTE.bgTint);
        g.addColorStop(1, "#efe4e4");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        // blooms
        for (const b of this.blooms) {
          const cx = W * b.rx + Math.sin(this.t * b.speed + b.phase) * W * 0.04;
          const cy = H * b.ry + Math.cos(this.t * b.speed * 0.8 + b.phase) * H * 0.04;
          const radius = Math.max(W, H) * b.r;
          const pulse = 0.22 + 0.1 * Math.sin(this.t * 0.6 + b.phase);
          const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
          bg.addColorStop(0, hexToRgba(b.color, pulse));
          bg.addColorStop(1, hexToRgba(b.color, 0));
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, W, H);
        }
      }
    }

    // GAME — orchestrates state, physics, spawning, collisions
    class Game {
      constructor() {
        this.background = new Background();
        this.player = new Player();
        this.obstacles = [];
        this.particles = [];
        this.gravity = 1500;
        this.flapVelocity = 480;
        this.speed = 240;
        this.spawnTimer = 0;
        this.spawnInterval = 1.55;
        this.groundH = 0;
        this.lastTime = null;
        this.running = true;
        this.rafId = null;
        this.reset();
        this.bindInput();
        this.rafId = requestAnimationFrame((t) => this.loop(t));
      }

      reset() {
        this.groundH = clamp(H * 0.05, 18, 40);
        this.player.reset();
        this.player.x = W * 0.28;
        this.player.y = H * 0.42;
        this.obstacles = [];
        this.particles = [];
        this.spawnTimer = 0;
        // first obstacle appears a moment after start so the player
        // has room to get its bearings
        this.spawnTimer = this.spawnInterval * 0.4;
      }

      spawnObstacle() {
        const minGap = clamp(H * 0.24, 150, 260);
        const gapH = minGap;
        const margin = H * 0.12;
        const gapY = rand(margin, H - this.groundH - margin - gapH);
        const width = clamp(W * 0.16, 64, 110);
        this.obstacles.push(new Obstacle(W + width, gapY, gapH, width));
      }

      spawnFlapParticles() {
        const n = 8;
        for (let i = 0; i < n; i++) {
          this.particles.push(
            new Particle(
              this.player.x - this.player.len * 0.3,
              this.player.y + rand(-6, 6)
            )
          );
        }
      }

      flap() {
        this.player.flap();
        this.spawnFlapParticles();
      }

      checkCollisions() {
        const p = this.player;

        // ground / ceiling
        if (p.y + p.radius >= H - this.groundH) return true;
        if (p.y - p.radius <= 0) return true;

        // pillars — fair collision using an inset rect per pillar body
        for (const o of this.obstacles) {
          const left = o.x + o.width * 0.06;
          const right = o.x + o.width * 0.94;
          if (p.x + p.radius < left || p.x - p.radius > right) continue;

          const topBound = o.gapY - p.radius * 0.15;
          const bottomBound = o.gapY + o.gapH + p.radius * 0.15;
          if (p.y - p.radius * 0.7 < topBound || p.y + p.radius * 0.7 > bottomBound) {
            return true;
          }
        }
        return false;
      }

      update(dt) {
        this.background.update(dt);
        this.player.update(dt, this.gravity, this.flapVelocity);

        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnObstacle();
          this.spawnTimer = this.spawnInterval;
        }

        for (const o of this.obstacles) o.update(dt, this.speed);
        this.obstacles = this.obstacles.filter((o) => !o.offscreen());

        for (const pt of this.particles) pt.update(dt);
        this.particles = this.particles.filter((pt) => pt.life > 0);

        if (this.checkCollisions()) {
          this.reset();
        }
      }

      draw() {
        this.background.draw(ctx);

        for (const o of this.obstacles) o.draw(ctx);

        // ground — a thin maroon-tinted strip with a soft top glow
        const gy = H - this.groundH;
        ctx.save();
        ctx.shadowColor = PALETTE.glow;
        ctx.shadowBlur = 16;
        const g = ctx.createLinearGradient(0, gy, 0, H);
        g.addColorStop(0, PALETTE.m700);
        g.addColorStop(1, PALETTE.m950);
        ctx.fillStyle = g;
        ctx.fillRect(0, gy, W, this.groundH);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(253,251,251,0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
        ctx.restore();

        for (const pt of this.particles) pt.draw(ctx);
        this.player.draw(ctx);
      }

      loop(timestamp) {
        if (!this.running) return;
        if (this.lastTime == null) this.lastTime = timestamp;
        let dt = (timestamp - this.lastTime) / 1000;
        dt = clamp(dt, 0, 0.033); // clamp to avoid big jumps on tab-switch
        this.lastTime = timestamp;

        this.update(dt);
        this.draw();

        this.rafId = requestAnimationFrame((t) => this.loop(t));
      }

      bindInput() {
        this.onFlap = (e) => {
          e.preventDefault();
          this.flap();
        };
        this.onKeyDown = (e) => {
          if (e.code === "Space") this.onFlap(e);
        };
        window.addEventListener("pointerdown", this.onFlap, { passive: false });
        window.addEventListener("keydown", this.onKeyDown);
      }

      destroy() {
        this.running = false;
        if (this.rafId) cancelAnimationFrame(this.rafId);
        window.removeEventListener("pointerdown", this.onFlap);
        window.removeEventListener("keydown", this.onKeyDown);
      }
    }

    const game = new Game();

    // Cleanup — tear down the loop and listeners on unmount so
    // remounting (e.g. React StrictMode, hot reload) never stacks
    // duplicate loops or input handlers.
    return () => {
      game.destroy();
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        overflow: "hidden",
        background: "#fdfbfb",
        overscrollBehavior: "none",
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
        touchAction: "none",
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          background: "#fdfbfb",
        }}
      />
    </div>
  );
}
