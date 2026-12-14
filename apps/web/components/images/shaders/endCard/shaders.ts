export const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec3 position;
in vec2 uv;

out vec2 vUv;

void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
}
`;

export const BLUR_FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_direction;
uniform float u_blurRadius;
uniform vec2 u_resolution;

in vec2 vUv;
out vec4 FragColor;

void main() {
    if (u_blurRadius < 0.001) {
        FragColor = texture(u_texture, vUv);
        return;
    }
    vec2 texel = (u_direction * max(0.5, u_blurRadius)) / max(vec2(1.0), u_resolution);
    vec4 sum = vec4(0.0);
    float totalWeight = 0.0;

    float sigma = max(1.0, u_blurRadius * 0.5);
    float twoSigmaSq = 2.0 * sigma * sigma;

    for (int i = -8; i <= 8; i++) {
        float offset = float(i);
        float weight = exp(-(offset * offset) / twoSigmaSq);
        vec2 sampleUv = clamp(vUv + texel * (offset * 0.5), 0.0, 1.0);
        sum += texture(u_texture, sampleUv) * weight;
        totalWeight += weight;
    }

    FragColor = sum / max(0.00001, totalWeight);
}
`;

export const END_CARD_FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

out vec4 FragColor;
in vec2 vUv;

uniform float u_canvasWidth;
uniform float u_canvasHeight;
uniform float u_trueOpacity;

uniform sampler2D u_imageTexture;
uniform sampler2D u_lumaImageTexture;
uniform float u_imageProgress;
uniform float u_imageAspect;
uniform float u_lumaWarp;
uniform float u_softEdgeDiffusion;

uniform float u_timer;
uniform float u_gradientOpacity;
uniform float u_gradientBlendMode;
uniform float u_dodgeBurn;
uniform float u_lumaDesaturate;
uniform float u_curvesContrast;
uniform float u_levelsSweepSpeed;
uniform float u_sweepPeriod;
uniform float u_sweepActiveStart;
uniform float u_sweepActiveLength;
uniform float u_sweepEasing;
uniform float u_scanStartLuma;
uniform float u_scanEndLuma;
uniform float u_scanBandWidth;

uniform float u_outsideParticlesVisibility;
uniform float u_outsideDotSize;
uniform float u_outsideDotSizeRandom;
uniform float u_outsideDotSpacing;
uniform float u_edgeRadius;
uniform float u_rotationAngle;
uniform float u_dispForce;
uniform float u_visibleWaveAffect;
uniform vec3 u_particleColor;
uniform float u_particleBoost;
uniform float u_particleBlendMode;
uniform float u_particleRgbShift;
uniform float u_particleRgbAngle;
uniform float u_particleRgbOpacity;
uniform float u_particleLumaSmoothMin;
uniform float u_particleLumaSmoothMax;

uniform float u_uvSpace;
uniform float u_turbSmoothMin;
uniform float u_turbSmoothMax;
uniform float u_turbContrast;
uniform vec3 u_accumulatedTurbulence;

uniform float u_visibleWaveFrequency;
uniform vec3 u_visibleWaveDirection;
uniform float u_noise3DSmoothMin;
uniform float u_noise3DSmoothMax;
uniform float u_noise3DContrast;
uniform float u_imageWave;
uniform float u_waveTime;

uniform vec2 u_cursorUv;
uniform vec2 u_cursorVel;
uniform float u_cursorPresence;
uniform vec3 u_cursorLightColor;
uniform vec3 u_cursorShadeColor;

float lvSmoothstep(float e0, float e1, float x) {
    if (e0 == e1) return x < e0 ? 0.0 : 1.0;
    float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
}

vec3 lvSmoothstep3(float e0, float e1, vec3 x) {
    if (e0 == e1) return step(vec3(e0), x);
    vec3 t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
}

float getProcessedContourLuma(vec4 imgSample) {
    if (imgSample.a <= 0.0001) return 0.0;

    float desat = clamp(u_lumaDesaturate, 0.0, 1.0);
    float rawLuma = dot(imgSample.rgb, vec3(0.299, 0.587, 0.114));
    vec3 procRgb = mix(imgSample.rgb, vec3(rawLuma), desat);
    float val = dot(procRgb, vec3(0.299, 0.587, 0.114));

    float sweepPeriod = max(0.1, u_sweepPeriod);
    float rawTime = mod(u_timer * max(0.01, u_levelsSweepSpeed), sweepPeriod);

    float activeStart = u_sweepActiveStart;
    float activeEnd = u_sweepActiveStart + max(0.1, u_sweepActiveLength);

    if (rawTime < activeStart || rawTime > activeEnd) {
        val = 0.0;
    } else {
        float progress = clamp((rawTime - activeStart) / max(0.1, u_sweepActiveLength), 0.0, 1.0);
        float easedProgress = pow(max(0.0, progress), max(0.01, u_sweepEasing));
        float scanPos = mix(u_scanStartLuma, u_scanEndLuma, easedProgress);

        float envelope = lvSmoothstep(0.0, 0.08, progress) * lvSmoothstep(1.0, 0.92, progress);
        float scanBand = lvSmoothstep(u_scanBandWidth, 0.0, abs(val - scanPos));

        val = pow(max(0.0, scanBand), 1.2) * envelope;
    }

    if (abs(u_curvesContrast) > 0.001) {
        float c = clamp(u_curvesContrast, -1.0, 1.0);
        if (c > 0.0) {
            val = mix(val, smoothstep(0.0, 1.0, val), c);
        } else {
            val = mix(val, 0.5 + (val - 0.5) * (1.0 + c), -c);
        }
    }

    return clamp(val, 0.0, 1.0) * imgSample.a;
}

vec2 getMediaUv(vec2 uvCoord, float viewAspect) {
    float imgAspect = max(0.001, u_imageAspect);
    vec2 imgUv = uvCoord;
    if (viewAspect > imgAspect) {
        float scaleY = viewAspect / imgAspect;
        imgUv.y = (uvCoord.y - 0.5) / scaleY + 0.5;
    } else {
        float scaleX = imgAspect / viewAspect;
        imgUv.x = (uvCoord.x - 0.5) / scaleX + 0.5;
    }
    return imgUv;
}

vec2 getLumaWarpOffset(float dispLuma, vec2 canvasRes) {
    return dispLuma * (vec2(u_lumaWarp) / canvasRes);
}

float getParticleLumaMatte(float procLuma) {
    float pMin = u_particleLumaSmoothMin;
    float pMax = max(u_particleLumaSmoothMin + 0.001, u_particleLumaSmoothMax);
    return smoothstep(pMin, pMax, procLuma);
}

struct SceneBackground {
    vec3 rgb;
    float alpha;
};

SceneBackground evaluateBackground(vec2 warpedUv, float viewAspect) {
    vec2 imgUv = getMediaUv(warpedUv, viewAspect);

    vec4 imgSample = texture(u_imageTexture, imgUv);
    vec4 lumaSample = texture(u_lumaImageTexture, imgUv);
    float softEdge = clamp(u_softEdgeDiffusion, 0.0, 1.0);
    float softAlpha = mix(imgSample.a, lumaSample.a, softEdge);
    float bgImageAlpha = softAlpha * clamp(u_imageProgress, 0.0, 1.0);
    vec3 unpremulLumaRGB = clamp(
        lumaSample.rgb / max(lumaSample.a, 0.001),
        0.0,
        1.0
    );
    vec3 bgImageRGB = imgSample.a > 0.001
        ? mix(imgSample.rgb, unpremulLumaRGB, softEdge * (1.0 - imgSample.a))
        : unpremulLumaRGB;

    float procLuma = getProcessedContourLuma(lumaSample);
    vec3 activeGradRGB = vec3(procLuma);
    float gradAlpha = clamp(u_gradientOpacity, 0.0, 1.0);

    vec3 compositeBgRGB = activeGradRGB;
    float compositeBgAlpha = gradAlpha;

    if (bgImageAlpha > 0.001) {
        vec3 b = clamp(bgImageRGB, 0.0, 1.0);
        vec3 f = clamp(activeGradRGB, 0.0, 1.0);
        vec3 blendedGradRGB;
        int gModeIdx = int(round(u_gradientBlendMode));
        switch (gModeIdx) {
            case 0: {
                blendedGradRGB = f;
                break;
            }
            case 1: {
                blendedGradRGB = clamp(b + f, 0.0, 1.0);
                break;
            }
            case 2: {
                blendedGradRGB = 1.0 - (1.0 - b) * (1.0 - f);
                break;
            }
            case 3: {
                blendedGradRGB = mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(vec3(0.5), b));
                break;
            }
            case 4: {
                blendedGradRGB = clamp(b * f, 0.0, 1.0);
                break;
            }
            case 5: {
                vec3 linB = pow(max(vec3(0.0), b), vec3(2.2));
                vec3 linF = pow(max(vec3(0.0), f), vec3(2.2));
                float burn = clamp(u_dodgeBurn, 0.0, 1.0);
                vec3 denom = max(vec3(0.0001), 1.0 - linF * burn);
                vec3 linDodge = clamp(linB / denom, 0.0, 1.0);
                blendedGradRGB = pow(linDodge, vec3(0.454545));
                break;
            }
            case 6: {
                vec3 D = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(max(vec3(0.0), b)), step(vec3(0.25), b));
                blendedGradRGB = mix(b - (1.0 - 2.0 * f) * b * (1.0 - b), b + (2.0 * f - 1.0) * (D - b), step(vec3(0.5), f));
                break;
            }
            case 7: {
                blendedGradRGB = mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(vec3(0.5), f));
                break;
            }
            case 8: {
                blendedGradRGB = abs(b - f);
                break;
            }
            default: {
                blendedGradRGB = clamp(b + f - 2.0 * b * f, 0.0, 1.0);
                break;
            }
        }
        compositeBgRGB = mix(bgImageRGB, blendedGradRGB, gradAlpha);
        compositeBgAlpha = max(gradAlpha, bgImageAlpha);
    }

    SceneBackground bg;
    bg.rgb = compositeBgRGB;
    bg.alpha = compositeBgAlpha * softAlpha;
    return bg;
}

vec3 blendParticleRGB(vec3 effectiveBgRGB, float compositeBgAlpha, vec3 srcColor) {
    vec3 b = clamp(effectiveBgRGB, 0.0, 1.0);
    vec3 f = clamp(srcColor, 0.0, 1.0);

    vec3 blendedParticleRGB;
    int modeIdx = int(round(u_particleBlendMode));
    switch (modeIdx) {
        case 0: {
            blendedParticleRGB = f;
            break;
        }
        case 1: {
            blendedParticleRGB = effectiveBgRGB + f;
            break;
        }
        case 2: {
            blendedParticleRGB = mix(f, 1.0 - (1.0 - b) * (1.0 - f), compositeBgAlpha);
            break;
        }
        case 3: {
            vec3 overlayResult = mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(vec3(0.5), b));
            blendedParticleRGB = mix(f, overlayResult, compositeBgAlpha);
            break;
        }
        case 4: {
            blendedParticleRGB = mix(f, clamp(b * f, 0.0, 1.0), compositeBgAlpha);
            break;
        }
        case 5: {
            vec3 linB = pow(max(vec3(0.0), b), vec3(2.2));
            vec3 linF = pow(max(vec3(0.0), f), vec3(2.2));
            float burn = clamp(u_dodgeBurn, 0.0, 1.0);
            vec3 denom = max(vec3(0.0001), 1.0 - linF * burn);
            vec3 linDodge = clamp(linB / denom, 0.0, 1.0);
            blendedParticleRGB = mix(f, pow(linDodge, vec3(0.454545)), compositeBgAlpha);
            break;
        }
        case 6: {
            vec3 D = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(max(vec3(0.0), b)), step(vec3(0.25), b));
            vec3 softLightResult = mix(b - (1.0 - 2.0 * f) * b * (1.0 - b), b + (2.0 * f - 1.0) * (D - b), step(vec3(0.5), f));
            blendedParticleRGB = mix(f, softLightResult, compositeBgAlpha);
            break;
        }
        case 7: {
            vec3 hardLightResult = mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(vec3(0.5), f));
            blendedParticleRGB = mix(f, hardLightResult, compositeBgAlpha);
            break;
        }
        case 8: {
            blendedParticleRGB = mix(f, abs(b - f), compositeBgAlpha);
            break;
        }
        default: {
            blendedParticleRGB = mix(f, clamp(b + f - 2.0 * b * f, 0.0, 1.0), compositeBgAlpha);
            break;
        }
    }

    return blendedParticleRGB;
}

float getParticleMixWeight(float maxParticleOpacity, float compositeBgAlpha) {
    float compositeAlpha = max(compositeBgAlpha, maxParticleOpacity);
    if (compositeBgAlpha <= 0.0001) return 1.0;
    if (compositeAlpha <= 0.0001) return 0.0;
    return clamp(maxParticleOpacity / compositeAlpha, 0.0, 1.0);
}

float hash12(vec2 p) {
    vec3 p3  = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

const mat3 m3Trig = mat3(
     0.00,  0.80,  0.60,
    -0.80,  0.36, -0.48,
    -0.60, -0.48,  0.64
);

float fbm3D(vec3 p) {
    vec3 q = p;
    q += 0.35 * sin(q.yzx * 1.4 + vec3(0.0, 2.1, 4.2));
    q += 0.25 * cos(q.zxy * 2.3 + vec3(1.5, 3.7, 0.8));

    float val = 0.0;
    float amp = 0.5;
    vec3 dir1 = vec3(0.81, 0.43, -0.39);
    vec3 dir2 = vec3(-0.42, 0.77, 0.48);
    vec3 dir3 = vec3(0.41, -0.47, 0.78);

    for (int i = 0; i < 4; i++) {
        float d1 = dot(q, dir1);
        float d2 = dot(q, dir2);
        float d3 = dot(q, dir3);

        float wave = sin(d1) * cos(d2) + sin(d2) * cos(d3) + sin(d3) * cos(d1);
        wave += 0.3 * sin(d1 * 1.3 - d2 * 1.7 + d3 * 1.1);

        val += amp * wave;

        q = m3Trig * q * 1.97 + vec3(1.71, 2.93, 4.17);
        q += 0.15 * sin(q.yzx * 1.8);
        amp *= 0.5;
    }
    return val * 0.55;
}

vec2 turbulenceNoise2D(vec2 p) {
    vec3 p1 = vec3(p.x * 3.6 + 12.34, p.y * 4.0 + 56.78, (p.x + p.y) * 2.4 + 91.23);
    vec3 p2 = p1 + vec3(74.52, 128.6, 140.1);
    vec2 val = vec2(dot(sin(p1), vec3(1.0)), dot(sin(p2), vec3(1.0)));

    p1 *= 2.0; p2 *= 2.0;
    val += 0.5 * vec2(dot(sin(p1), vec3(1.0)), dot(sin(p2), vec3(1.0)));

    p1 *= 2.0; p2 *= 2.0;
    val += 0.25 * vec2(dot(sin(p1), vec3(1.0)), dot(sin(p2), vec3(1.0)));

    return val * 0.57142857;
}

float segDistSq1D(vec2 p, vec2 warpVec, float invWarpLenSq) {
    float t = clamp(-dot(p, warpVec) * invWarpLenSq, 0.0, 1.0);
    vec2 r = p + warpVec * t;
    return dot(r, r);
}

float minRgbWarpSegDistSq(vec2 d0, vec2 warpVec, float invWarpLenSq, vec2 rgbShiftVec, bool hasRgbShift) {
    if (invWarpLenSq <= 0.0) {
        float g = dot(d0, d0);
        if (!hasRgbShift) return g;
        vec2 dR = d0 - rgbShiftVec;
        vec2 dB = d0 + rgbShiftVec;
        return min(g, min(dot(dR, dR), dot(dB, dB)));
    }
    float g = segDistSq1D(d0, warpVec, invWarpLenSq);
    if (!hasRgbShift) return g;
    return min(
        g,
        min(
            segDistSq1D(d0 - rgbShiftVec, warpVec, invWarpLenSq),
            segDistSq1D(d0 + rgbShiftVec, warpVec, invWarpLenSq)
        )
    );
}

vec3 evalParticlesSDF(vec2 screenUv, vec2 canvasRes, float viewAspect, float vMask, float bgAlpha) {
    if (vMask <= 0.0001) {
        return vec3(0.0);
    }

    float sweepPeriod = max(0.1, u_sweepPeriod);
    float rawTime = mod(u_timer * max(0.01, u_levelsSweepSpeed), sweepPeriod);
    float activeStart = u_sweepActiveStart;
    float activeEnd = u_sweepActiveStart + max(0.1, u_sweepActiveLength);
    if ((rawTime < activeStart || rawTime > activeEnd) && u_particleLumaSmoothMin > 0.0001 && u_curvesContrast >= -0.001) {
        return vec3(0.0);
    }

    float rgbGate = smoothstep(0.0, 0.05, max(0.0, u_particleRgbOpacity));
    float rgbShiftLattice = max(0.0, u_particleRgbShift) * 0.1 * rgbGate;
    bool hasRgbShift = rgbShiftLattice > 0.0001;
    float rgbAngleRad = radians(u_particleRgbAngle);
    vec2 rgbShiftVec = vec2(cos(rgbAngleRad), sin(rgbAngleRad)) * rgbShiftLattice;

    float angleRad = radians(-u_rotationAngle);
    float cA = cos(angleRad);
    float sA = sin(angleRad);
    mat2 rotMat = mat2(cA, -sA, sA, cA);
    mat2 unrotMat = mat2(cA, sA, -sA, cA);

    float spacing = max(0.02, u_outsideDotSpacing);
    float invSpacing = 1.0 / spacing;
    float uvMultiplier = max(0.0001, u_uvSpace * 5.0);
    float smMin = u_turbSmoothMin;
    float smMax = max(u_turbSmoothMin + 0.001, u_turbSmoothMax);
    float contrast = max(0.01, u_turbContrast);
    float dispForceHalf = max(0.0, u_dispForce) * 0.5;

    vec2 basePixel = (screenUv - 0.5) * canvasRes * 0.1;
    vec2 warpFullVec = vec2(u_lumaWarp * 0.1);
    float warpLenSq = dot(warpFullVec, warpFullVec);
    float invWarpLenSq = (warpLenSq > 1e-6) ? (1.0 / warpLenSq) : 0.0;
    vec2 halfWarpVec = warpFullVec * 0.5;
    vec2 midWarpedPixel = basePixel + halfWarpVec;
    vec2 p_unrot = unrotMat * midWarpedPixel;
    float centerRowF = floor(p_unrot.y * invSpacing + 0.5);

    float waveFreq = u_visibleWaveFrequency * 100.0;
    float n3DMin = u_noise3DSmoothMin;
    float n3DMax = max(u_noise3DSmoothMin + 0.001, u_noise3DSmoothMax);
    float n3DContrast = max(0.01, u_noise3DContrast);
    float noiseFactor = clamp(u_visibleWaveAffect, 0.0, 2.0);
    float sizeMin = max(0.0, 1.0 - 0.85 * noiseFactor);
    float sizeMax = 1.0 + 0.85 * noiseFactor;

    float minStableRadius = 0.08;
    float innerFeatherCircle = 1.0 - clamp(u_edgeRadius, 0.01, 0.99);

    float maxDotSize = max(0.0, u_outsideDotSize + max(0.0, u_outsideDotSizeRandom));
    float maxRawRadius = maxDotSize * 0.002 * max(1.0, sizeMax);
    float maxDotRadius = max(minStableRadius, maxRawRadius);
    float maxOuterRadius = maxDotRadius * 1.1;
    float maxOuterRadiusSq = maxOuterRadius * maxOuterRadius;
    float preNoiseRadius = maxOuterRadius + dispForceHalf * 1.41421356;
    float preNoiseRadiusSq = preNoiseRadius * preNoiseRadius;

    float maxAxisDisp = (abs(cA) + abs(sA)) * dispForceHalf;
    vec2 unrotReach = vec2(maxOuterRadius + maxAxisDisp) + abs(unrotMat * rgbShiftVec) + abs(unrotMat * halfWarpVec);
    int searchRadX = clamp(int(ceil(unrotReach.x * invSpacing)), 1, 24);
    int searchRadY = clamp(int(ceil(unrotReach.y * invSpacing)), 1, 24);
    int searchSpanX = searchRadX * 2;
    float searchRadXF = float(searchRadX);

    vec2 cStep = rotMat * vec2(spacing, 0.0);
    vec3 accumWeights = vec3(0.0);

    for (int r = -searchRadY; r <= searchRadY; r++) {
        float row = centerRowF + float(r);
        if (row < -220.0 || row > 219.0) continue;

        float isEven = 1.0 - fract(row * 0.5) * 2.0;
        float offset_honeycomb = isEven * spacing * 0.5;

        float centerColF = floor((p_unrot.x - offset_honeycomb) * invSpacing + 0.5);
        float startCol = centerColF - searchRadXF;
        vec2 localStart = vec2(startCol * spacing + offset_honeycomb, row * spacing);
        vec2 gridCenter = rotMat * localStart;

        for (int c_idx = 0; c_idx <= searchSpanX; c_idx++) {
            float col = startCol + float(c_idx);
            if (col < -220.0 || row > 219.0) {
                gridCenter += cStep;
                continue;
            }
            if (col > 219.0) {
                gridCenter += cStep;
                continue;
            }

            if (minRgbWarpSegDistSq(basePixel - gridCenter, warpFullVec, invWarpLenSq, rgbShiftVec, hasRgbShift) >= preNoiseRadiusSq) {
                gridCenter += cStep;
                continue;
            }

            vec2 noiseDisp = vec2(0.0);
            if (u_dispForce > 0.0001) {
                vec2 sampleP = gridCenter * uvMultiplier + u_accumulatedTurbulence.xy;
                vec2 rawNoise2D = turbulenceNoise2D(sampleP);
                vec2 normNoise2D = clamp(rawNoise2D * 0.5 + 0.5, 0.0, 1.0);
                vec2 smoothNoise2D = smoothstep(smMin, smMax, normNoise2D);
                vec2 powNoise2D = pow(max(vec2(0.0), smoothNoise2D), vec2(contrast));
                noiseDisp = (powNoise2D * 2.0 - 1.0) * dispForceHalf;
            }

            vec2 displacedCenter = gridCenter + noiseDisp;
            vec2 baseDiff = basePixel - displacedCenter;

            if (minRgbWarpSegDistSq(baseDiff, warpFullVec, invWarpLenSq, rgbShiftVec, hasRgbShift) < maxOuterRadiusSq) {
                vec2 unwarpedUv = displacedCenter * 10.0 / canvasRes + 0.5;
                vec2 lumaUv = getMediaUv(unwarpedUv, viewAspect);
                float lumaAtDot = getProcessedContourLuma(textureLod(u_lumaImageTexture, lumaUv, 0.0));
                float dotLumaMatte = getParticleLumaMatte(lumaAtDot);

                if (dotLumaMatte > 0.0001) {
                    vec2 diff = baseDiff + warpFullVec * lumaAtDot;
                    float distGSq = dot(diff, diff);
                    float distRSq = distGSq;
                    float distBSq = distGSq;
                    float minDistSq = distGSq;
                    if (hasRgbShift) {
                        vec2 diffR = diff - rgbShiftVec;
                        vec2 diffB = diff + rgbShiftVec;
                        distRSq = dot(diffR, diffR);
                        distBSq = dot(diffB, diffB);
                        minDistSq = min(distGSq, min(distRSq, distBSq));
                    }

                    if (minDistSq < maxOuterRadiusSq) {
                        float sizeRand = hash12(vec2(col * 17.13 + 43.71, row * 91.37 + 19.83));
                        float randomizedDotSize = u_outsideDotSize + (u_outsideDotSizeRandom >= 0.0
                            ? sizeRand * u_outsideDotSizeRandom
                            : (sizeRand - 1.0) * (-u_outsideDotSizeRandom));
                        float rawRadiusBase = max(0.0, randomizedDotSize) * 0.002;

                        vec3 noisePos3D = vec3(displacedCenter * waveFreq, 0.0) + u_visibleWaveDirection;
                        float noiseVal3D = fbm3D(noisePos3D);
                        float normN3D = clamp(noiseVal3D * 0.5 + 0.5, 0.0, 1.0);
                        float smoothN3D = smoothstep(n3DMin, n3DMax, normN3D);
                        float powN3D = pow(max(0.0, smoothN3D), n3DContrast);
                        float noiseMod = mix(1.0, mix(sizeMin, sizeMax, powN3D), min(1.0, noiseFactor));

                        float rawRadius = rawRadiusBase * noiseMod;
                        float dotRadius = max(minStableRadius, rawRadius);
                        float outerRadius = dotRadius * 1.1;

                        if (rawRadius > 0.00001 && minDistSq < outerRadius * outerRadius) {
                            float subpixelFade = smoothstep(0.0, minStableRadius, rawRadius);
                            float innerRadius = dotRadius * innerFeatherCircle;
                            vec3 covRGB;
                            if (hasRgbShift) {
                                vec3 dists = sqrt(vec3(distRSq, distGSq, distBSq));
                                covRGB = lvSmoothstep3(outerRadius, innerRadius, dists) * vMask * subpixelFade;
                            } else {
                                float distCircle = sqrt(distGSq);
                                covRGB = vec3(lvSmoothstep(outerRadius, innerRadius, distCircle) * vMask * subpixelFade);
                            }
                            float maxCov = max(covRGB.r, max(covRGB.g, covRGB.b));
                            if (maxCov > 0.0001) {
                                vec3 dotMaxOpacity = covRGB * (dotLumaMatte * vMask);
                                vec3 dotMixRGB = vec3(
                                    getParticleMixWeight(dotMaxOpacity.r, bgAlpha),
                                    getParticleMixWeight(dotMaxOpacity.g, bgAlpha),
                                    getParticleMixWeight(dotMaxOpacity.b, bgAlpha)
                                );
                                accumWeights = accumWeights + dotMixRGB * (1.0 - accumWeights);
                            }
                        }
                    }
                }
            }

            gridCenter += cStep;
        }
    }

    return accumWeights;
}

void main() {
    vec2 canvasRes = vec2(max(1.0, u_canvasWidth), max(1.0, u_canvasHeight));
    float viewAspect = max(0.001, canvasRes.x / canvasRes.y);

    vec2 baseUv = vUv;
    if (u_imageWave > 0.0) {
        float wt = u_waveTime;
        vec2 p = vUv * vec2(viewAspect, 1.0);
        vec2 dirA = vec2(0.8, 0.6);
        vec2 dirB = vec2(-0.6, 0.8);
        float wA = sin(dot(p, dirA) * 5.0 + wt * 1.1);
        float wB = sin(dot(p, dirB) * 7.0 - wt * 0.8) * 0.5;
        vec2 waveOffset = (dirB * wA + dirA * wB) * u_imageWave * min(canvasRes.x, canvasRes.y);
        baseUv += waveOffset / canvasRes;
    }

    vec2 dotFieldUv = vUv;
    float curFalloff = 0.0;
    if (u_cursorPresence > 0.001) {
        vec2 dCur = (vUv - u_cursorUv) * vec2(viewAspect, 1.0);
        float d2 = dot(dCur, dCur);
        float d = sqrt(d2) + 0.28;
        curFalloff = exp(-d2 / 0.85) * u_cursorPresence;
        float ripple = sin(d * 6.5 - u_waveTime * 2.4);
        vec2 dirN = dCur / d;
        vec2 lensOffset = (dirN * (0.012 + 0.003 * ripple) + u_cursorVel * 0.008) * curFalloff / vec2(viewAspect, 1.0);
        baseUv -= lensOffset * 0.8;
        dotFieldUv -= lensOffset;
    }

    vec2 preImgUv = getMediaUv(baseUv, viewAspect);
    float dispLuma = getProcessedContourLuma(texture(u_lumaImageTexture, preImgUv));
    vec2 warpedUv = baseUv + getLumaWarpOffset(dispLuma, canvasRes);

    SceneBackground bg = evaluateBackground(warpedUv, viewAspect);

    float vMask = clamp(u_outsideParticlesVisibility, 0.0, 1.0);
    bool useDiffusedSoftEdge = u_softEdgeDiffusion > 0.0001;
    float edgeMask = 1.0;
    if (useDiffusedSoftEdge) {
        float lumaAlpha = texture(u_lumaImageTexture, getMediaUv(dotFieldUv, viewAspect)).a;
        float rawEdge = smoothstep(0.05, 0.68, min(bg.alpha, lumaAlpha));
        edgeMask = rawEdge * rawEdge * (0.55 + 0.45 * rawEdge);
    }
    vec3 pWeights = (edgeMask > 0.0001 && vMask > 0.0001)
        ? clamp(evalParticlesSDF(dotFieldUv, canvasRes, viewAspect, vMask, bg.alpha) * (1.0 + 0.18 * curFalloff), 0.0, 1.0) * edgeMask
        : vec3(0.0);
    float rgbOp = clamp(u_particleRgbOpacity, 0.0, 1.0);
    float pAvg = (pWeights.r + pWeights.g + pWeights.b) * 0.3333333;
    vec3 effectiveWeights = mix(vec3(pAvg), pWeights, rgbOp * 0.55);
    vec3 pChroma = (pWeights - vec3(pAvg)) * rgbOp * 0.38 * clamp(u_particleBoost, 0.25, 1.8) * edgeMask;

    vec3 srcColor = u_particleColor * max(0.0, u_particleBoost);
    vec3 straightRGB;
    if (useDiffusedSoftEdge) {
        vec3 blendedParticleRGB = clamp(blendParticleRGB(bg.rgb, 1.0, srcColor), 0.0, 1.0);
        straightRGB = clamp(mix(bg.rgb, blendedParticleRGB, effectiveWeights) + pChroma, 0.0, 1.0);
    } else {
        vec3 effectiveBgRGB = bg.rgb * bg.alpha;
        vec3 blendedParticleRGB = clamp(blendParticleRGB(effectiveBgRGB, bg.alpha, srcColor), 0.0, 1.0);
        vec3 finalRGB = mix(effectiveBgRGB, blendedParticleRGB, effectiveWeights) + pChroma * bg.alpha;
        straightRGB = clamp(finalRGB / max(bg.alpha, 0.0001), 0.0, 1.0);
    }

    if (u_cursorPresence > 0.001) {
        vec2 dCur = (vUv - u_cursorUv) * vec2(viewAspect, 1.0);
        float d2 = dot(dCur, dCur);
        float lightPool = exp(-d2 / 0.90) * u_cursorPresence;
        vec2 dirN = dCur / (sqrt(d2) + 0.32);
        float dipole = clamp(dot(dirN, normalize(vec2(-0.65, -0.75))), -1.0, 1.0);
        float litBand = lightPool * (0.65 + 0.35 * max(0.0, dipole)) * edgeMask;
        float shadeBand = exp(-d2 / 1.45) * (1.0 - exp(-d2 / 0.18)) * (0.35 + 0.65 * max(0.0, -dipole)) * u_cursorPresence * edgeMask;

        straightRGB = mix(straightRGB, u_cursorLightColor, clamp(litBand * 0.22, 0.0, 0.28));
        straightRGB = mix(straightRGB, u_cursorShadeColor, clamp(shadeBand * 0.19, 0.0, 0.24));
    }

    FragColor = vec4(clamp(straightRGB, 0.0, 1.0), bg.alpha * u_trueOpacity);
}
`;
