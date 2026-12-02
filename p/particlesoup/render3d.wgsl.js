// WebGPU 3D Render Shaders for ParticleSoup
// Billboard quads with perspective projection, depth fog, directional shading, and AO
export const RENDER_SHADER_3D = /* wgsl */`

struct Params {
  viewProj: mat4x4f,       // offset 0, 64 bytes
  cameraPos: vec3f,        // offset 64
  fogDensity: f32,         // offset 76
  lightDir: vec3f,         // offset 80 — normalized directional light direction
  pointSize: f32,          // offset 92
  resolution: vec2f,       // offset 96
  glow: f32,               // offset 104
  speedColor: f32,         // offset 108
  colors: array<vec4f, 8>, // offset 112, 128 bytes
  // Total: 240 bytes → padded to 256
}

struct Particle {
  x: f32,
  y: f32,
  z: f32,
  vx: f32,
  vy: f32,
  vz: f32,
  species: u32,
  ao: f32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
  _p4: u32,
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
  @location(3) ao: f32,
  @location(4) viewDepth: f32,       // distance from camera
}

@vertex
fn vs_main(in: VertexInput) -> VertexOutput {
  let p = particles[in.instance];
  let worldPos = vec3f(p.x, p.y, p.z);

  // Transform to clip space
  var clipPos = params.viewProj * vec4f(worldPos, 1.0);

  // Compute speed
  let vel = vec3f(p.vx, p.vy, p.vz);
  let speed = length(vel);

  // Compute point size in pixels
  let size = max(1.0, params.pointSize);

  // Billboard the quad: offset clip-space position by quad corner in pixel space
  let pixelOffset = in.quadPos * size * 0.5;
  let ndcOffset = vec2f(
    pixelOffset.x / (params.resolution.x * 0.5),
    pixelOffset.y / (params.resolution.y * 0.5),
  );
  clipPos.x += ndcOffset.x * clipPos.w;
  clipPos.y += ndcOffset.y * clipPos.w;

  // View depth: distance from camera to particle
  let viewDepth = length(worldPos - params.cameraPos);

  var out: VertexOutput;
  out.position = clipPos;
  out.quadCoord = in.quadPos;
  out.speed = speed;
  out.species = p.species;
  out.ao = p.ao;
  out.viewDepth = viewDepth;
  return out;
}

@fragment
fn fs_main(in: VertexOutput) -> @location(0) vec4f {
  // Circular particle discard
  let coord = in.quadCoord;
  let r2 = dot(coord, coord);
  if (r2 > 1.0) {
    discard;
  }

  // Base color from species
  let speciesIdx = clamp(in.species, 0u, 7u);
  let base = params.colors[speciesIdx].xyz;

  // Speed-based brightness
  let speedFactor = min(in.speed * 0.2, 1.0) * params.speedColor;
  var color = base + speedFactor * (1.0 - base);

  // Directional shading: gentle top-lit hemisphere combined with AO
  let shade = 0.5 + 0.5 * dot(params.lightDir, vec3f(0.0, 1.0, 0.0));

  // Ambient occlusion: particles in dense clusters get darker
  let aoFactor = 0.4 + 0.6 * in.ao;

  // Apply shading and AO
  color = color * aoFactor * shade;

  // Depth fog: particles far from camera fade out
  let fogFactor = exp(-params.fogDensity * in.viewDepth);

  // Solid circle with soft edge
  let r = sqrt(r2);
  var alpha = 1.0 - smoothstep(0.7, 1.0, r);

  // Apply fog to alpha
  alpha *= fogFactor;

  return vec4f(color, alpha);
}
`;
