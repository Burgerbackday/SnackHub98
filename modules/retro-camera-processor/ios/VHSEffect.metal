#include <metal_stdlib>
using namespace metal;

struct VHSUniforms {
  float time;
  float intensity;
  float2 resolution;
};

struct VHSVertexOut {
  float4 position [[position]];
  float2 uv;
};

vertex VHSVertexOut vhs_vertex(uint vertexId [[vertex_id]]) {
  constexpr float2 positions[3] = {{-1, -1}, {3, -1}, {-1, 3}};
  constexpr float2 coordinates[3] = {{0, 1}, {2, 1}, {0, -1}};
  VHSVertexOut output;
  output.position = float4(positions[vertexId], 0, 1);
  output.uv = coordinates[vertexId];
  return output;
}

static float vhsHash(float value) {
  return fract(sin(value) * 43758.5453123f);
}

static float vhsHash2(float2 value) {
  return fract(sin(dot(value, float2(127.1f, 311.7f))) * 43758.5453123f);
}

static float vhsSmoothNoise(float value) {
  float whole = floor(value);
  float fraction = fract(value);
  float curve = fraction * fraction * (3.f - 2.f * fraction);
  return mix(vhsHash(whole), vhsHash(whole + 1.f), curve);
}

fragment float4 vhs_fragment(
  VHSVertexOut input [[stage_in]],
  texture2d<float> texture [[texture(0)]],
  constant VHSUniforms& uniforms [[buffer(0)]]) {
  constexpr sampler sampleTexture(filter::linear, address::clamp_to_edge);
  float2 uv = input.uv;
  float time = uniforms.time;
  float intensity = clamp(uniforms.intensity, 0.f, 1.f);

  // Tracking distortion band that scrolls down the frame, like a worn tape.
  float bandY = fract(time * 0.17f);
  float bandMask = smoothstep(0.07f, 0.f, abs(uv.y - bandY));
  float tracking = (vhsSmoothNoise(uv.y * 9.f + time * 2.8f) - 0.5f)
    * 0.055f * intensity * bandMask;
  float edgeGlitch = (vhsHash2(float2(floor(uv.y * 150.f), floor(time * 18.f))) - 0.5f)
    * 0.045f * intensity * bandMask;
  // Slight constant horizontal wobble across the whole frame (tape transport jitter).
  float globalWobble = (vhsSmoothNoise(time * 4.3f) - 0.5f) * 0.0012f * intensity;
  uv.x = saturate(uv.x + tracking + edgeGlitch + globalWobble);

  float line = floor(uv.y * uniforms.resolution.y);
  float jitter = (vhsHash2(float2(line, floor(time * 30.f))) - 0.5f) * 0.0018f * intensity;
  uv.x = saturate(uv.x + jitter);

  float2 direction = uv - 0.5f;
  float distanceFromCenter = length(direction);
  float2 redUV = saturate(uv + direction * distanceFromCenter * 0.009f * intensity);
  float2 blueUV = saturate(uv - direction * distanceFromCenter * 0.007f * intensity);
  float4 base = texture.sample(sampleTexture, uv);
  float3 color = float3(
    texture.sample(sampleTexture, redUV).r,
    base.g,
    texture.sample(sampleTexture, blueUV).b);

  // VHS tapes degrade chroma more than luma; reds bleed into orange,
  // blues wash out, and the overall image picks up a slight green-cyan cast.
  float3x3 colorMatrix = float3x3(
    float3(0.82f, 0.05f, 0.02f),
    float3(0.03f, 0.96f, 0.04f),
    float3(0.02f, 0.06f, 0.84f));
  float3 degraded = colorMatrix * color + float3(-0.03f, 0.03f, 0.04f) * intensity;
  color = mix(color, degraded, intensity);

  // VHS tape grain — coarser than film grain, with slight streaks.
  float grain = vhsHash2(float2(uv.x * uniforms.resolution.x, uv.y * uniforms.resolution.y)
    + float2(time * 71.3f, time * 37.1f));
  float grainStreak = vhsHash2(float2(floor(uv.x * uniforms.resolution.x * 0.5f),
    uv.y * uniforms.resolution.y + time * 50.f));
  color += ((grain - 0.5f) * 0.08f + (grainStreak - 0.5f) * 0.03f) * intensity;

  // VHS scanlines — tighter and heavier than broadcast, characteristic of consumer tapes.
  float scanY = fract(uv.y * 480.f);
  float scanline = smoothstep(0.f, 0.38f, scanY) * smoothstep(1.f, 0.62f, scanY);
  color *= 1.f - (1.f - scanline) * 0.42f * intensity;

  float headDistance = abs(uv.y - fract(time * 0.38f));
  color += smoothstep(0.004f, 0.f, headDistance) * 0.22f * intensity;

  float2 vignetteUV = uv * (1.f - uv.yx);
  color *= pow(max(vignetteUV.x * vignetteUV.y * 16.f, 0.0001f), 0.45f * intensity);
  return float4(saturate(color), base.a);
}
