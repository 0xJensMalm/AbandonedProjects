// WebGPU Render Shaders for ParticleSoup
// Two passes: solid particles + additive glow overlay
export const RENDER_SHADER = /* wgsl */`

struct Params {
  resolution: vec2f,        // offset 0
  camera: vec2f,            // offset 8
  zoom: f32,                // offset 16
  pointSize: f32,           // offset 20
  glow: f32,                // offset 24 — glow intensity (0 = off, 1 = full)
  speedColor: f32,          // offset 28
  colors: array<vec4f, 8>,  // offset 32, 128 bytes
  // Total: 160 bytes
}

struct Particle {
  x: f32,
  y: f32,
  vx: f32,
  vy: f32,
  species: u32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;

struct VertexInput {
  @location(0) quadPos: vec2f,       // quad corner: (-1,-1), (1,-1), (-1,1), (1,1)
  @builtin(instance_index) instance: u32,
}

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) quadCoord: vec2f,     // -1..1 quad coordinate
  @location(1) speed: f32,
  @location(2) @interpolate(flat) species: u32,
}

// ── Solid particle pass ──

@vertex
fn vs_main(in: VertexInput) -> VertexOutput {
  let p = particles[in.instance];
  let pos = vec2f(p.x, p.y);
  let vel = vec2f(p.vx, p.vy);
  let speed = length(vel);

  let offset = (pos - params.camera) * params.zoom;
  let clipCenter = vec2f(
    offset.x / (params.resolution.x * 0.5),
    -offset.y / (params.resolution.y * 0.5),
  );

  let size = max(1.0, params.pointSize * params.zoom);

  let pixelOffset = in.quadPos * size * 0.5;
  let clipOffset = vec2f(
    pixelOffset.x / (params.resolution.x * 0.5),
    pixelOffset.y / (params.resolution.y * 0.5),
  );

  var out: VertexOutput;
  out.position = vec4f(clipCenter + clipOffset, 0.0, 1.0);
  out.quadCoord = in.quadPos;
  out.speed = speed;
  out.species = p.species;
  return out;
}

@fragment
fn fs_main(in: VertexOutput) -> @location(0) vec4f {
  let coord = in.quadCoord;
  let r2 = dot(coord, coord);
  if (r2 > 1.0) {
    discard;
  }

  let speciesIdx = clamp(in.species, 0u, 7u);
  let base = params.colors[speciesIdx].xyz;

  let speedFactor = min(in.speed * 0.2, 1.0) * params.speedColor;
  let color = base + speedFactor * (1.0 - base);

  // Hard-edged solid circle
  let r = sqrt(r2);
  let alpha = 1.0 - smoothstep(0.7, 1.0, r);

  return vec4f(color, alpha);
}

// ── Additive glow pass ──
// Draws particles at 3-5× size with soft radial falloff and additive blending.
// This makes dense clusters glow and preserves color vibrancy at all zoom levels.

@vertex
fn vs_glow(in: VertexInput) -> VertexOutput {
  let p = particles[in.instance];
  let pos = vec2f(p.x, p.y);
  let vel = vec2f(p.vx, p.vy);
  let speed = length(vel);

  let offset = (pos - params.camera) * params.zoom;
  let clipCenter = vec2f(
    offset.x / (params.resolution.x * 0.5),
    -offset.y / (params.resolution.y * 0.5),
  );

  // Glow quad is 4× the base particle size
  let baseSize = max(1.0, params.pointSize * params.zoom);
  let glowSize = baseSize * (3.0 + params.glow * 2.0);

  let pixelOffset = in.quadPos * glowSize * 0.5;
  let clipOffset = vec2f(
    pixelOffset.x / (params.resolution.x * 0.5),
    pixelOffset.y / (params.resolution.y * 0.5),
  );

  var out: VertexOutput;
  out.position = vec4f(clipCenter + clipOffset, 0.0, 1.0);
  out.quadCoord = in.quadPos;
  out.speed = speed;
  out.species = p.species;
  return out;
}

@fragment
fn fs_glow(in: VertexOutput) -> @location(0) vec4f {
  let coord = in.quadCoord;
  let r2 = dot(coord, coord);
  if (r2 > 1.0) {
    discard;
  }

  let speciesIdx = clamp(in.species, 0u, 7u);
  let base = params.colors[speciesIdx].xyz;

  let speedFactor = min(in.speed * 0.2, 1.0) * params.speedColor;
  let color = base + speedFactor * (1.0 - base);

  // Soft gaussian-ish falloff
  let r = sqrt(r2);
  let falloff = exp(-3.0 * r2);

  // Scale by glow intensity — alpha controls how much light is added
  let alpha = falloff * params.glow * 0.35;

  return vec4f(color, alpha);
}
`;
