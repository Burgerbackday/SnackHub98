import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WebView } from 'react-native-webview';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioSampleListener, type AudioSample } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { onMediaOpen } from '../lib/media-events';
import { getMediaVisualization, setMediaVisualization, subscribeMediaVisualization, type MediaVisualization } from '../lib/media-player-settings';
import { getSystemVolume, setSystemVolume, subscribeSystemVolume } from '../lib/system-volume';
import { getAppleMusicRemoteState, isAppleMusicRemoteAvailable, nextAppleMusicTrack, pauseAppleMusic, playAppleMusic, previousAppleMusicTrack, requestAppleMusicAuthorization, seekAppleMusic, type AppleMusicRemoteState } from 'apple-music-remote';
import type { AppId, AppLanguage } from './catalog';
import { VisionVisualizer } from './vision-visualizer';
import { getBurningOneAnomaly } from '../lib/burning-one-anomaly';
import { VirtualFilePicker } from '../components/virtual-file-picker';

type Kind = 'audio' | 'video';
type SourceMode = 'local' | 'appleMusic';
type VideoRotation = 0 | 90 | 180 | 270;
type Item = { name: string; uri: string; kind: Kind };
type Menu = 'file' | 'view' | 'play' | 'favorites' | 'go' | 'help';
const videos = new Set(['mp4', 'mov', 'm4v', 'webm', 'avi']);
const mediaKind = (name: string, mime?: string | null): Kind => mime?.startsWith('video/') || videos.has(name.split('.').pop()?.toLowerCase() ?? '') ? 'video' : 'audio';
const clock = (n: number) => { const s = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0; return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const BAND_COUNT = 28;
const quietBands = () => Array.from({ length: BAND_COUNT }, () => 0.025);
export type AudioFeatures = { left: number[]; right: number[]; centroid: number; tone: number; stereo: number; balance: number; rise: number; onset: number; vocal: number; percussion: number };
const quietFeatures = (): AudioFeatures => ({ left: quietBands(), right: quietBands(), centroid: 0.35, tone: 0.4, stereo: 0, balance: 0, rise: 0, onset: 0, vocal: 0, percussion: 0 });

function spectrum(signal: number[]) {
  return Array.from({ length: BAND_COUNT }, (_, band) => {
    const bin = 1 + Math.round(Math.pow(band / Math.max(1, BAND_COUNT - 1), 1.65) * Math.max(2, signal.length / 2 - 2));
    let real = 0;
    let imaginary = 0;
    signal.forEach((value, i) => {
      const phase = (2 * Math.PI * bin * i) / signal.length;
      real += value * Math.cos(phase);
      imaginary -= value * Math.sin(phase);
    });
    return Math.sqrt(real * real + imaginary * imaginary) / Math.max(1, signal.length);
  });
}

function analyzeSample(sample: AudioSample) {
  const channels = sample.channels.filter((channel) => channel.frames.length);
  if (!channels.length) return { bands: quietBands(), energy: 0, left: quietBands(), right: quietBands(), centroid: 0.35, tone: 0.4, stereo: 0, balance: 0, vocal: 0, percussion: 0 };
  const frameCount = Math.min(256, ...channels.map((channel) => channel.frames.length));
  const stride = Math.max(1, Math.floor(frameCount / 128));
  const signals = channels.slice(0, 2).map(() => [] as number[]);
  let squareSum = 0;
  const channelSquares = channels.slice(0, 2).map(() => 0);
  for (let frame = 0; frame < frameCount; frame += stride) {
    const mixed = channels.reduce((sum, channel) => sum + (channel.frames[frame] ?? 0), 0) / channels.length;
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * frame) / Math.max(1, frameCount - 1));
    signals.forEach((signal, channelIndex) => {
      const value = channels[channelIndex].frames[frame] ?? 0;
      signal.push(value * window);
      channelSquares[channelIndex] += value * value;
    });
    squareSum += mixed * mixed;
  }
  const leftRaw = spectrum(signals[0]);
  const rightRaw = signals[1] ? spectrum(signals[1]) : leftRaw;
  const raw = leftRaw.map((value, index) => (value + rightRaw[index]) * 0.5);
  const peak = Math.max(0.012, ...leftRaw, ...rightRaw);
  const normalize = (values: number[]) => values.map((value, index) => Math.min(1, Math.pow(value / peak, 0.58) * (0.82 + Math.sin(index * 1.7) * 0.08)));
  const left = normalize(leftRaw);
  const right = normalize(rightRaw);
  const bands = left.map((value, index) => (value + right[index]) * 0.5);
  const total = raw.reduce((sum, value) => sum + value, 0) || 1;
  const centroid = raw.reduce((sum, value, index) => sum + value * index, 0) / total / (BAND_COUNT - 1);
  let dominant = 2;
  for (let index = 3; index < BAND_COUNT - 4; index++) if (raw[index] > raw[dominant]) dominant = index;
  const leftRms = Math.sqrt((channelSquares[0] ?? 0) / Math.max(1, signals[0].length));
  const rightRms = Math.sqrt((channelSquares[1] ?? channelSquares[0] ?? 0) / Math.max(1, signals[0].length));
  const stereo = left.reduce((sum, value, index) => sum + Math.abs(value - right[index]), 0) / BAND_COUNT;
  const balance = (rightRms - leftRms) / Math.max(0.001, rightRms + leftRms);
  const vocal = bands.slice(7, 19).reduce((sum, value) => sum + value, 0) / 12;
  const percussion = bands.slice(20).reduce((sum, value) => sum + value, 0) / 8;
  return { bands, left, right, centroid, tone: dominant / (BAND_COUNT - 1), stereo, balance, vocal, percussion, energy: Math.min(1, Math.sqrt(squareSum / Math.max(1, signals[0].length)) * 4.5) };
}

function syntheticBands(time: number, active: boolean) {
  return Array.from({ length: BAND_COUNT }, (_, index) => {
    if (!active) return 0.03;
    const mirror = Math.abs(index - (BAND_COUNT - 1) / 2) / (BAND_COUNT / 2);
    const pulse = Math.sin(time * 7.1 + index * 1.31) * 0.19 + Math.sin(time * 3.7 - index * 0.73) * 0.13;
    return Math.max(0.08, Math.min(0.82, 0.48 - mirror * 0.2 + pulse));
  });
}

function fractalHtml(width: number, height: number) {
  const aspect = Math.max(1, width / Math.max(1, height));
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>*{box-sizing:border-box}html,body,canvas{margin:0;width:100%;height:100%;overflow:hidden;background:#000}canvas{image-rendering:pixelated}</style></head><body><canvas id="f"></canvas><script>
  const c=document.getElementById('f'),x=c.getContext('2d',{alpha:false});
  const W=${Math.min(240, Math.max(144, Math.round(width / 4)))},H=${Math.min(160, Math.max(96, Math.round(height / 4)))};
  c.width=W;c.height=H;const image=x.createImageData(W,H),p=image.data;const aspect=${aspect.toFixed(4)};
  let frame=0,energy=0,bass=.03,treble=.03,phase=0,rendering=false;
  function palette(i,max,shift){if(i>=max)return[0,0,4];const t=i/max;return[Math.floor(18+215*(.5+.5*Math.sin(6.283*(t*2.2+shift)))),Math.floor(12+175*(.5+.5*Math.sin(6.283*(t*1.4+shift+.33)))),Math.floor(32+220*(.5+.5*Math.sin(6.283*(t*1.8+shift+.67))))]}
  function draw(){if(rendering)return;rendering=true;const zoom=Math.pow(1.012,frame),span=3.15/zoom*(1+energy*.09);const max=Math.min(110,52+Math.floor(frame/12)+Math.round(energy*16));const cr0=.13182590420533+Math.sin(phase*.31)*.035,ci0=-.743643887037151+Math.cos(phase*.23)*.025;let k=0;
    for(let py=0;py<H;py++){const ci=ci0+((py/H)-.5)*span;
      for(let px=0;px<W;px++){const cr=cr0+((px/W)-.5)*span*aspect;let zr=0,zi=0,i=0;
        while(zr*zr+zi*zi<=4&&i<max){const nr=zr*zr-zi*zi+cr;zi=2*zr*zi+ci;zr=nr;i++}
        if(i<max){const smooth=i+1-Math.log2(Math.log2(Math.max(2,zr*zr+zi*zi)));const rgb=palette(smooth,max,phase*.016+treble*.08);p[k++]=rgb[0];p[k++]=rgb[1];p[k++]=rgb[2]}else{p[k++]=0;p[k++]=0;p[k++]=6}p[k++]=255;
      }}x.putImageData(image,0,0);frame+=1+energy*1.2;phase+=1;rendering=false}
  window.setBands=function(values,level){let total=0,high=0;for(let i=0;i<values.length;i++){total+=values[i];if(i>values.length*.7)high+=values[i]}bass=values.length?values.slice(0,Math.max(1,Math.floor(values.length*.2))).reduce((a,b)=>a+b,0)/Math.max(1,Math.floor(values.length*.2)):.03;treble=high/Math.max(1,Math.ceil(values.length*.3));energy=energy*.55+Math.max(level,total/Math.max(1,values.length))*.45};
  draw();setInterval(draw,180);
  </script></body></html>`;
}

export function FractalVisualizer({ bands, energy, active, name, position }: { bands: number[]; energy: number; active: boolean; name: string; position: string }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const web = useRef<WebView>(null);
  const html = useMemo(() => fractalHtml(size.width, size.height), [size.height, size.width]);
  const lastSent = useRef(0);
  useEffect(() => {
    if (!active) return;
    const now = Date.now();
    if (now - lastSent.current < 140) return;
    lastSent.current = now;
    const payload = JSON.stringify({ bands, energy });
    web.current?.injectJavaScript(`window.setBands&&window.setBands(${payload}.bands,${payload}.energy);true;`);
  }, [active, bands, energy]);
  return <View onLayout={(event) => { const { width, height } = event.nativeEvent.layout; if (width !== size.width || height !== size.height) setSize({ width, height }); }} style={s.fractalRoot}>
    {size.width > 0 && size.height > 0 && <WebView ref={web} key={`${size.width}x${size.height}`} pointerEvents="none" source={{ html }} originWhitelist={['*']} scrollEnabled={false} javaScriptEnabled style={s.fractalWeb} />}
    <View pointerEvents="none" style={s.fractalCaption}><Text numberOfLines={1} style={s.fractalTrack}>{name}</Text><Text style={s.fractalTime}>{position}</Text></View>
    <Text pointerEvents="none" style={s.fractalName}>FRACTAL · {active ? 'LIVE' : 'PAUSED'}</Text>
  </View>;
}

export function AlchemyVisualizer({ bands, energy, active, name, position }: { bands: number[]; energy: number; active: boolean; name: string; position: string }) {
  return <View style={s.alchemy}>
    <View style={[s.alchemyHalo, { opacity: 0.12 + energy * 0.2, transform: [{ rotate: '45deg' }, { scale: 0.8 + energy * 0.4 }] }]} />
    <View style={s.alchemyBars}>{bands.map((level, index) => {
      const distance = Math.abs(index - (bands.length - 1) / 2) / (bands.length / 2);
      const height = 15 + level * 77 + (1 - distance) * energy * 28;
      return <View key={index} style={s.alchemyColumn}><LinearGradient colors={['#31006f', '#2032d5', '#00b9ff', '#44f2bc', '#d8ff68', '#fffbd0']} locations={[0, 0.25, 0.5, 0.7, 0.88, 1]} style={[s.alchemyFlame, { height, opacity: active ? 0.72 + level * 0.28 : 0.3 }]} /><View style={[s.alchemyReflection, { height: Math.max(2, height * 0.18), opacity: 0.2 + level * 0.18 }]} /></View>;
    })}</View>
    <View style={s.alchemyHorizon} />
    <View style={s.alchemyCaption}><Text numberOfLines={1} style={s.alchemyTrack}>{name}</Text><Text style={s.alchemyTime}>{position}</Text></View>
    <Text style={s.alchemyName}>ALCHEMY</Text>
  </View>;
}

function warlockHtml(width: number, height: number) {
  const w = Math.max(180, Math.min(640, Math.round(width * 1.25)));
  const h = Math.max(110, Math.min(420, Math.round(height * 1.25)));
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>html,body,canvas{margin:0;width:100%;height:100%;overflow:hidden;background:#05070b}canvas{display:block}</style></head><body><canvas id="w"></canvas><script>
  const canvas=document.getElementById('w'),ctx=canvas.getContext('2d',{alpha:false}),echo=document.createElement('canvas'),fx=echo.getContext('2d'),W=${w},H=${h};canvas.width=echo.width=W;canvas.height=echo.height=H;
  let bands=Array(28).fill(.025),target=bands.slice(),energy=.02,targetEnergy=.02,phase=0,hue=315,last=performance.now(),mode=0,nextMode=6200,flux=0;
  const avg=(a,b)=>{let s=0,n=0;for(let i=a;i<Math.min(b,bands.length);i++){s+=bands[i];n++}return n?s/n:0};
  function arm(radius,angle,bass,mid,high,index){ctx.beginPath();for(let j=0;j<=22;j++){const q=j/22,band=bands[Math.min(27,Math.floor(q*28))],bend=Math.sin(q*5.2+phase*1.7+index*.9)*(7+mid*19)+Math.sin(q*11-phase)*(2+high*8),r=radius*(.1+q*(.72+bass*.22))+band*radius*.12,a=angle+bend/Math.max(18,r)+(mode===1?Math.sin(q*Math.PI)*.34:mode===2?q*.46:0),x=Math.cos(a)*r,y=Math.sin(a)*r;j?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.lineWidth=1.2+energy*3.8;ctx.strokeStyle='hsla('+((hue+index*24)%360)+',95%,'+(66+high*22)+'%,'+(.38+energy*.5)+')';ctx.stroke();ctx.lineWidth=5+bass*22;ctx.strokeStyle='hsla('+((hue+55+index*13)%360)+',92%,58%,'+(.035+mid*.12)+')';ctx.stroke();const ex=Math.cos(angle)*radius*(.79+bass*.17),ey=Math.sin(angle)*radius*(.79+bass*.17),ring=5+high*15+flux*14;for(let k=3;k>=0;k--){ctx.beginPath();ctx.arc(ex,ey,ring+k*(4+high*5),0,Math.PI*2);ctx.lineWidth=1.1+high*1.8;ctx.strokeStyle='hsla('+((hue+105+k*17)%360)+',100%,78%,'+(.18+k*.08+flux*.2)+')';ctx.stroke()}}
  function draw(now){const dt=Math.min(40,now-last);last=now;phase+=dt*.00022*(1+avg(8,20)*2.5);let delta=0;for(let i=0;i<28;i++){const old=bands[i];bands[i]+=(target[i]-bands[i])*.18;delta+=Math.max(0,bands[i]-old)}energy+=(targetEnergy-energy)*.12;flux=flux*.88+Math.min(1,delta*1.8)*.12;if(now>nextMode){mode=(mode+1)%3;nextMode=now+6200+Math.random()*3800;hue=(hue+73+Math.random()*76)%360}const bass=avg(0,6),mid=avg(6,18),high=avg(18,28);fx.fillStyle='hsla('+((hue+175)%360)+',45%,'+(5+mid*8)+'%,'+(.075+high*.035)+')';fx.fillRect(0,0,W,H);fx.save();fx.translate(W/2,H/2);fx.rotate((mid-.35)*.012);const zoom=1.006+bass*.012;fx.scale(zoom,zoom);fx.translate(-W/2,-H/2);fx.globalAlpha=.91-energy*.08;fx.drawImage(canvas,0,0);fx.restore();ctx.globalCompositeOperation='source-over';ctx.drawImage(echo,0,0);ctx.save();ctx.translate(W/2,H/2);ctx.globalCompositeOperation='lighter';const symmetry=mode===0?4:mode===1?6:8,radius=Math.min(W,H)*(.46+energy*.09);for(let i=0;i<symmetry;i++)arm(radius,i*Math.PI*2/symmetry+phase*(mode===2?-.45:.24),bass,mid,high,i);if(bass>.24||flux>.16){const glow=18+bass*Math.min(W,H)*.21,g=ctx.createRadialGradient(0,0,0,0,0,glow);g.addColorStop(0,'hsla('+((hue+35)%360)+',100%,72%,'+(.2+bass*.35)+')');g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,glow,0,Math.PI*2);ctx.fill()}ctx.restore();requestAnimationFrame(draw)}
  window.setBands=(values,level)=>{target=values.map(v=>Math.max(.015,Math.min(1,v)));targetEnergy=Math.max(.01,Math.min(1,level))};ctx.fillStyle='#05070b';ctx.fillRect(0,0,W,H);fx.fillStyle='#05070b';fx.fillRect(0,0,W,H);requestAnimationFrame(draw);
  </script></body></html>`;
}

export function WarlockVisualizer({ bands, energy, active, name, position }: { bands: number[]; energy: number; active: boolean; name: string; position: string }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const web = useRef<WebView>(null);
  const html = useMemo(() => warlockHtml(size.width, size.height), [size.height, size.width]);
  const lastSent = useRef(0);
  useEffect(() => { const now = Date.now(); if (now - lastSent.current < 70) return; lastSent.current = now; const safe = active ? bands : bands.map(() => 0.025); web.current?.injectJavaScript(`window.setBands&&window.setBands(${JSON.stringify(safe)},${active ? energy : 0.01});true;`); }, [active, bands, energy]);
  return <View onLayout={(event) => { const { width, height } = event.nativeEvent.layout; if (width !== size.width || height !== size.height) setSize({ width, height }); }} style={s.fractalRoot}>
    {size.width > 0 && size.height > 0 && <WebView ref={web} key={`${size.width}x${size.height}`} pointerEvents="none" source={{ html }} originWhitelist={['*']} scrollEnabled={false} javaScriptEnabled style={s.fractalWeb} />}
    <View pointerEvents="none" style={s.fractalCaption}><Text numberOfLines={1} style={s.fractalTrack}>{name}</Text><Text style={s.fractalTime}>{position}</Text></View><Text pointerEvents="none" style={s.fractalName}>WARLOCK · {active ? 'FOURIER LIVE' : 'PAUSED'}</Text>
  </View>;
}

function alchemy2Html(width: number, height: number, songName: string) {
  const w = Math.max(180, Math.min(640, Math.round(width * 1.25)));
  const h = Math.max(110, Math.min(420, Math.round(height * 1.25)));
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>*{box-sizing:border-box}html,body,canvas{margin:0;width:100%;height:100%;overflow:hidden;background:#05070b}canvas{display:block}</style></head><body><canvas id="a"></canvas><script>
  const canvas=document.getElementById('a'),ctx=canvas.getContext('2d',{alpha:false}),echo=document.createElement('canvas'),fx=echo.getContext('2d');
  const W=${w},H=${h}; canvas.width=echo.width=W;canvas.height=echo.height=H;
  const seedText=${JSON.stringify(songName)};
  let seed=2166136261>>>0;for(let i=0;i<seedText.length;i++){seed^=seedText.charCodeAt(i);seed=Math.imul(seed,16777619)>>>0}
  let fingerprint=seed,fingerprintFrames=0,finalized=false,rngState=seed||1;
  const random=()=>{rngState^=rngState<<13;rngState^=rngState>>>17;rngState^=rngState<<5;return(rngState>>>0)/4294967296};
  let bands=Array(28).fill(.025),target=bands.slice(),left=target.slice(),right=target.slice(),energy=.02,targetEnergy=.02,phase=0,last=performance.now(),scene=0,nextScene=5200,lastScene=0;
  let feature={centroid:.35,tone:.4,stereo:0,balance:0,rise:0,onset:0,vocal:0,percussion:0},smooth={...feature};
  let palette=[],nodes=[],particles=[],stripeAngle=0,distortion=.1;
  const avg=(a,b)=>{let s=0,n=0;for(let i=a;i<Math.min(b,bands.length);i++){s+=bands[i];n++}return n?s/n:0};
  function configure(first){rngState=(fingerprint^Math.imul(scene+1,2654435761))>>>0;const base=Math.floor(random()*360);palette=[base,(base+38+random()*45)%360,(base+145+random()*70)%360,(base+225+random()*55)%360];stripeAngle=random()*Math.PI;distortion=.08+random()*.34;const count=3+Math.floor(random()*4);const old=nodes;nodes=Array.from({length:count},(_,i)=>({a:random()*6.28,b:random()*6.28,sx:.35+random()*.85,sy:.3+random()*.9,ox:(random()-.5)*.55,oy:(random()-.5)*.48,size:.045+random()*.075,band:Math.floor(random()*24),trail:old[i]?.trail||[]}));if(first){ctx.fillStyle='hsl('+palette[0]+',45%,12%)';ctx.fillRect(0,0,W,H)}}
  function changeScene(now){scene++;lastScene=now;nextScene=now+5200+random()*5200;for(const n of nodes){const p=n.trail[n.trail.length-1];if(p)for(let j=0;j<5;j++)particles.push({x:p.x,y:p.y,vx:(random()-.5)*2.4,vy:(random()-.5)*2.4,life:1,size:1+random()*3})}configure(false)}
  function draw(now){
    const dt=Math.min(40,now-last);last=now;
    for(const key in smooth)smooth[key]+=(feature[key]-smooth[key])*((key==='rise'||key==='onset')?.18:.06);
    phase+=dt*.00017*(1+smooth.tone*2+Math.max(0,smooth.rise));for(let i=0;i<bands.length;i++)bands[i]+=(target[i]-bands[i])*.16;energy+=(targetEnergy-energy)*.1;
    if(now>nextScene||(smooth.onset>.24&&smooth.rise>.07&&now-lastScene>2800))changeScene(now);
    const bass=avg(0,6),mid=avg(6,18),high=avg(18,28),base=(palette[0]+smooth.tone*35)%360;
    fx.globalCompositeOperation='source-over';fx.fillStyle='hsla('+base+',52%,'+(11+mid*13)+'%,'+(.095+high*.035)+')';fx.fillRect(0,0,W,H);
    fx.save();fx.translate(W/2,H/2);fx.rotate((smooth.balance+Math.sin(phase)*smooth.stereo)*.012);const zoom=1.002+bass*.009+Math.max(0,smooth.rise)*.006;fx.scale(zoom,zoom);fx.translate(-W/2,-H/2);fx.globalAlpha=.885-energy*.045;fx.drawImage(canvas,Math.sin(phase*.7)*distortion*5,Math.cos(phase*.5)*distortion*4);fx.restore();
    ctx.globalCompositeOperation='source-over';ctx.drawImage(echo,0,0);
    const gradient=ctx.createLinearGradient(0,0,Math.cos(stripeAngle)*W,Math.sin(stripeAngle)*H);gradient.addColorStop(0,'hsla('+palette[0]+',75%,48%,'+(.045+bass*.08)+')');gradient.addColorStop(.5,'hsla('+palette[1]+',70%,55%,'+(.035+mid*.07)+')');gradient.addColorStop(1,'hsla('+palette[2]+',75%,48%,'+(.04+high*.07)+')');ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
    ctx.save();ctx.translate(W/2,H/2);ctx.rotate(stripeAngle+Math.sin(phase*.2)*.18);for(let i=-5;i<=5;i++){const b=bands[(i+14)%bands.length],y=i*H*.115+Math.sin(phase*1.2+i)*H*.035;ctx.strokeStyle='hsla('+palette[(i+8)%palette.length]+',90%,62%,'+(.025+b*.13)+')';ctx.lineWidth=8+b*34;ctx.beginPath();ctx.moveTo(-W,y);ctx.bezierCurveTo(-W*.25,y+mid*35,W*.25,y-high*28,W,y+smooth.rise*22);ctx.stroke()}ctx.restore();
    if(distortion>.12){ctx.globalAlpha=.16+smooth.onset*.16;for(let i=0;i<4;i++){const y=((phase*67+i*H*.27)%H)|0,hh=2+bands[(i*7+scene)%28]*12,shift=(bands[(i*5+3)%28]-.35)*distortion*42;ctx.drawImage(echo,0,y,W,hh,shift,y,W,hh)}ctx.globalAlpha=1}
    ctx.globalCompositeOperation='screen';for(let index=0;index<nodes.length;index++){const n=nodes[index],channel=index%2?right:left,level=channel[n.band]||.1,x=W*(.5+n.ox+Math.sin(phase*n.sx+n.a)*(.18+smooth.stereo*.12)),y=H*(.5+n.oy+Math.cos(phase*n.sy+n.b)*(.16+smooth.vocal*.08));n.trail.push({x,y});if(n.trail.length>18)n.trail.shift();ctx.beginPath();n.trail.forEach((p,j)=>j?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.lineWidth=2+level*9;ctx.strokeStyle='hsla('+palette[index%4]+',95%,68%,'+(.08+level*.23)+')';ctx.stroke();const radius=Math.min(W,H)*(n.size+level*.045+smooth.onset*.018);for(let k=0;k<3;k++){ctx.beginPath();ctx.arc(x,y,radius+k*(3+high*4),0,Math.PI*2);ctx.lineWidth=1+level*2;ctx.strokeStyle='hsla('+palette[(index+k+1)%4]+',100%,80%,'+(.22+level*.3-k*.045)+')';ctx.stroke()}const g=ctx.createRadialGradient(x,y,0,x,y,radius*1.8);g.addColorStop(0,'hsla('+palette[index%4]+',100%,68%,'+(.24+level*.25)+')');g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,radius*1.8,0,Math.PI*2);ctx.fill()}
    ctx.globalCompositeOperation='lighter';particles=particles.filter(p=>p.life>.02);for(const p of particles){p.x+=p.vx*dt*.04;p.y+=p.vy*dt*.04;p.life*=.965;ctx.fillStyle='hsla('+palette[Math.floor(p.size)%4]+',100%,75%,'+p.life+')';ctx.fillRect(p.x,p.y,p.size,p.size)}ctx.globalCompositeOperation='source-over';requestAnimationFrame(draw)
  }
  window.setBands=function(values,level,nextFeature){target=values.map(v=>Math.max(.015,Math.min(1,v)));targetEnergy=Math.max(.01,Math.min(1,level));if(nextFeature){feature=nextFeature;left=nextFeature.left||target;right=nextFeature.right||target}if(!finalized){for(let i=0;i<values.length;i+=3){fingerprint^=(Math.round(values[i]*15)+i*17);fingerprint=Math.imul(fingerprint,16777619)>>>0}fingerprintFrames++;if(fingerprintFrames>=36){finalized=true;configure(false)}}};
  configure(true);fx.fillStyle='hsl('+palette[0]+',45%,12%)';fx.fillRect(0,0,W,H);requestAnimationFrame(draw);
  </script></body></html>`;
}

export function Alchemy2Visualizer({ bands, energy, features, active, name, position }: { bands: number[]; energy: number; features: AudioFeatures; active: boolean; name: string; position: string }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const web = useRef<WebView>(null);
  const html = useMemo(() => alchemy2Html(size.width, size.height, name), [name, size.height, size.width]);
  const lastSent = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (now - lastSent.current < 70) return;
    lastSent.current = now;
    const safeBands = active ? bands : bands.map(() => 0.025);
    const safeFeatures = active ? features : quietFeatures();
    web.current?.injectJavaScript(`window.setBands&&window.setBands(${JSON.stringify(safeBands)},${active ? energy : 0.01},${JSON.stringify(safeFeatures)});true;`);
  }, [active, bands, energy, features]);
  return <View onLayout={(event) => { const { width, height } = event.nativeEvent.layout; if (width !== size.width || height !== size.height) setSize({ width, height }); }} style={s.fractalRoot}>
    {size.width > 0 && size.height > 0 && <WebView ref={web} key={`${name}-${size.width}x${size.height}`} pointerEvents="none" source={{ html }} originWhitelist={['*']} scrollEnabled={false} javaScriptEnabled style={s.fractalWeb} />}
    <View pointerEvents="none" style={s.fractalCaption}><Text numberOfLines={1} style={s.fractalTrack}>{name}</Text><Text style={s.fractalTime}>{position}</Text></View>
    <Text pointerEvents="none" style={s.fractalName}>ALCHEMY 2 · {active ? 'FOURIER LIVE' : 'PAUSED'}</Text>
  </View>;
}

function Splash() { return <View style={s.splash}><View style={[s.frame, s.red]} /><View style={[s.frame, s.green]} /><View style={[s.frame, s.blue]} /><View style={[s.frame, s.yellow]} /><View style={s.flag}><View style={[s.tile, { backgroundColor: '#e73522' }]} /><View style={[s.tile, { backgroundColor: '#65b82e' }]} /><View style={[s.tile, { backgroundColor: '#188ee3' }]} /><View style={[s.tile, { backgroundColor: '#f4c400' }]} /></View><Text style={s.splashText}>Windows{`\n`}Media™</Text></View>; }
function Button({ text, onPress, disabled }: { text: string; onPress: () => void; disabled?: boolean }) { return <SoundPressable disabled={disabled} onPress={onPress} style={[s.button, disabled && s.disabled]}><Text style={s.buttonText}>{text}</Text></SoundPressable>; }
function Entry({ text, keyText, checked, disabled, onPress }: { text: string; keyText?: string; checked?: boolean; disabled?: boolean; onPress?: () => void }) { return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [s.entry, pressed && !disabled && s.entryHot]}><View style={s.tick}>{checked && <View style={s.checkMark}><View style={s.checkShort} /><View style={s.checkLong} /></View>}</View><Text style={[s.entryText, disabled && s.dim]}>{text}</Text>{keyText && <Text style={[s.keyText, disabled && s.dim]}>{keyText}</Text>}</SoundPressable>; }
const Rule = () => <View style={s.rule} />;

export function WindowsMediaPlayerApp({ language, openApp }: { language: AppLanguage; openApp: (id: AppId) => void }) {
  const es = language === 'es';
  const [items, setItems] = useState<Item[]>([]);
  const [sourceMode, setSourceMode] = useState<SourceMode>('local');
  const [appleMusic, setAppleMusic] = useState<AppleMusicRemoteState>({ available: false, authorization: 'unknown', playing: false, title: '', artist: '', album: '', duration: 0, position: 0 });
  const [kind, setKind] = useState<Kind | null>(null);
  const [audioIndex, setAudioIndex] = useState(0);
  const [videoIndex, setVideoIndex] = useState(0);
  const [videoState, setVideoState] = useState({ time: 0, duration: 0, playing: false });
  const [videoRotation, setVideoRotation] = useState<VideoRotation>(0);
  const [videoViewport, setVideoViewport] = useState({ width: 0, height: 0 });
  const [playerHeight, setPlayerHeight] = useState(0);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [favorites, setFavorites] = useState<Item[]>([]);
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<'about' | 'properties' | null>(null);
  const [visible, setVisible] = useState({ nav: true, controls: true, display: true, status: true });
  const [progressWidth, setProgressWidth] = useState(0);
  const [volumeWidth, setVolumeWidth] = useState(0);
  const [volume, setVolume] = useState(getSystemVolume().level);
  const [muted, setMuted] = useState(getSystemVolume().muted);
  const [visualization, setVisualizationState] = useState<MediaVisualization>(getMediaVisualization);
  const [sampleBands, setSampleBands] = useState(quietBands);
  const [sampleEnergy, setSampleEnergy] = useState(0);
  const [audioFeatures, setAudioFeatures] = useState<AudioFeatures>(quietFeatures);
  const previousAnalysis = useRef({ bands: quietBands(), energy: 0 });
  const audioPlayer = useAudioPlayer(null, { updateInterval: 100, keepAudioSessionActive: true });
  const audio = useAudioPlayerStatus(audioPlayer);
  const video = useVideoPlayer(null, (player) => { player.keepScreenOnWhilePlaying = true; player.audioMixingMode = 'mixWithOthers'; });
  const index = kind === 'video' ? videoIndex : audioIndex;
  const current = items[index] ?? null;
  const time = kind === 'video' ? videoState.time : audio.currentTime;
  const duration = kind === 'video' ? videoState.duration : audio.duration;
  const playing = kind === 'video' ? videoState.playing : audio.playing;
  const remoteActive = sourceMode === 'appleMusic';
  const displayedTime = remoteActive ? appleMusic.position : time;
  const displayedDuration = remoteActive ? appleMusic.duration : duration;
  const displayedPlaying = remoteActive ? appleMusic.playing : playing;
  const visualBands = useMemo(() => audioPlayer.isAudioSamplingSupported && kind === 'audio' ? sampleBands : syntheticBands(time, playing), [audioPlayer.isAudioSamplingSupported, kind, playing, sampleBands, time]);
  const sidewaysVideo = videoRotation === 90 || videoRotation === 270;
  const videoStyle = videoViewport.width > 0 && videoViewport.height > 0 ? {
    width: sidewaysVideo ? videoViewport.height : videoViewport.width,
    height: sidewaysVideo ? videoViewport.width : videoViewport.height,
    transform: [{ rotate: `${videoRotation}deg` as `${number}deg` }],
  } : s.video;

  useAudioSampleListener(audioPlayer, (sample) => {
    const analyzed = analyzeSample(sample);
    const previous = previousAnalysis.current;
    const onset = analyzed.bands.reduce((sum, value, index) => sum + Math.max(0, value - previous.bands[index]), 0) / BAND_COUNT;
    const rise = Math.max(-1, Math.min(1, (analyzed.energy - previous.energy) * 5));
    previousAnalysis.current = { bands: analyzed.bands, energy: analyzed.energy };
    setSampleBands((previous) => analyzed.bands.map((value, i) => previous[i] * 0.54 + value * 0.46));
    setSampleEnergy((previous) => previous * 0.48 + analyzed.energy * 0.52);
    setAudioFeatures((current) => ({
      left: analyzed.left.map((value, index) => current.left[index] * 0.55 + value * 0.45),
      right: analyzed.right.map((value, index) => current.right[index] * 0.55 + value * 0.45),
      centroid: current.centroid * 0.7 + analyzed.centroid * 0.3,
      tone: current.tone * 0.78 + analyzed.tone * 0.22,
      stereo: current.stereo * 0.65 + analyzed.stereo * 0.35,
      balance: current.balance * 0.7 + analyzed.balance * 0.3,
      rise,
      onset: Math.min(1, onset * 3.5),
      vocal: current.vocal * 0.65 + analyzed.vocal * 0.35,
      percussion: current.percussion * 0.58 + analyzed.percussion * 0.42,
    }));
  });

  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'mixWithOthers' }); }, []);
  useEffect(() => subscribeMediaVisualization(setVisualizationState), []);
  useEffect(() => subscribeSystemVolume((s) => { setVolume(s.level); setMuted(s.muted); }), []);
  useEffect(() => { audioPlayer.volume = volume; audioPlayer.muted = muted; video.volume = volume; video.muted = muted; }, [audioPlayer, muted, video, volume]);
  useEffect(() => { const timer = setInterval(() => setVideoState({ time: video.currentTime, duration: video.duration, playing: video.playing }), 350); return () => clearInterval(timer); }, [video]);
  useEffect(() => {
    if (!remoteActive) return;
    let mounted = true;
    const refresh = async () => { const state = await getAppleMusicRemoteState(); if (mounted) setAppleMusic(state); };
    void refresh();
    const timer = setInterval(() => void refresh(), 900);
    return () => { mounted = false; clearInterval(timer); };
  }, [remoteActive]);

  const load = (incoming: Item[]) => {
    if (!incoming.length) return;
    setSourceMode('local');
    const nextKind = incoming[0].kind;
    const compatible = incoming.filter((item) => item.kind === nextKind);
    if (nextKind === 'audio') { video.pause(); audioPlayer.pause(); setKind('audio'); setItems(compatible); setAudioIndex(0); setSampleBands(quietBands()); setSampleEnergy(0); setAudioFeatures(quietFeatures()); previousAnalysis.current = { bands: quietBands(), energy: 0 }; audioPlayer.replace({ uri: compatible[0].uri, name: compatible[0].name }); audioPlayer.play(); }
    else { audioPlayer.pause(); setKind('video'); setItems(compatible); setVideoIndex(0); video.replace(compatible[0].uri); video.play(); }
  };
  useEffect(() => onMediaOpen('music', (incoming) => load(incoming.map((item) => ({ ...item, kind: mediaKind(item.name) })))), [items, kind]);
  const openFiles = () => { setMenu(null); setFilePickerOpen(true); };
  const connectAppleMusic = async () => {
    setMenu(null);
    if (!isAppleMusicRemoteAvailable()) { setMessage(es ? 'Apple Music Remote requiere una build nativa de iOS.' : 'Apple Music Remote requires a native iOS build.'); return; }
    const authorization = await requestAppleMusicAuthorization();
    if (authorization !== 'authorized') { setAppleMusic((state) => ({ ...state, authorization })); setMessage(es ? 'Acceso a la biblioteca multimedia denegado o restringido.' : 'Media library access was denied or restricted.'); return; }
    video.pause(); audioPlayer.pause();
    const state = await getAppleMusicRemoteState();
    setAppleMusic(state); setSourceMode('appleMusic');
    setMessage(state.title ? `${state.title}${state.artist ? ` · ${state.artist}` : ''}` : (es ? 'Conectado a Música. Inicia una canción en la app Música.' : 'Connected to Music. Start a song in the Music app.'));
  };
  const disconnectAppleMusic = () => { setSourceMode('local'); setMenu(null); setMessage(es ? 'Reproductor local activo.' : 'Local player active.'); };
  const select = (i: number) => { if (kind === 'video') { setVideoIndex(i); video.replace(items[i].uri); video.play(); } else { setAudioIndex(i); setSampleBands(quietBands()); setAudioFeatures(quietFeatures()); previousAnalysis.current = { bands: quietBands(), energy: 0 }; audioPlayer.replace({ uri: items[i].uri, name: items[i].name }); audioPlayer.play(); } };
  const seek = (n: number) => { const value = Math.max(0, Math.min(displayedDuration, n)); if (remoteActive) void seekAppleMusic(value); else if (kind === 'video') video.currentTime = value; else void audioPlayer.seekTo(value); };
  const previous = () => { if (remoteActive) void previousAppleMusicTrack(); else if (current) select(Math.max(0, index - 1)); };
  const next = () => { if (remoteActive) void nextAppleMusicTrack(); else if (items.length > 1) select(Math.min(items.length - 1, index + 1)); };
  const toggle = () => { setMenu(null); if (remoteActive) { void (appleMusic.playing ? pauseAppleMusic() : playAppleMusic()); return; } if (!current) return openFiles(); if (kind === 'video') video.playing ? video.pause() : video.play(); else audio.playing ? audioPlayer.pause() : audioPlayer.play(); };
  const stop = () => { setMenu(null); if (remoteActive) { void pauseAppleMusic(); void seekAppleMusic(0); } else { kind === 'video' ? video.pause() : audioPlayer.pause(); seek(0); } };
  const close = () => { video.pause(); audioPlayer.pause(); audioPlayer.replace(null); setItems([]); setKind(null); setMenu(null); };
  const go = (id: AppId) => { setMenu(null); openApp(id); };
  const flip = (key: keyof typeof visible) => setVisible((v) => ({ ...v, [key]: !v[key] }));
  const rotateVideo = (rotation: VideoRotation) => { setVideoRotation(rotation); setMenu(null); setMessage(es ? `Orientación del video: ${rotation}°` : `Video orientation: ${rotation}°`); };
  const addFavorite = () => { if (current && !favorites.some((f) => f.uri === current.uri)) setFavorites((f) => [...f, current]); setMenu(null); };

  useEffect(() => {
    if (kind !== 'audio' || !audio.didJustFinish || audioIndex >= items.length - 1) return;
    const nextIndex = audioIndex + 1;
    setAudioIndex(nextIndex);
    audioPlayer.replace({ uri: items[nextIndex].uri, name: items[nextIndex].name });
    audioPlayer.play();
  }, [audio.didJustFinish, audioIndex, audioPlayer, items, kind]);

  const drop = menu && <View style={[s.dropdown, menu === 'view' && { left: 38, minWidth: 260 }, menu === 'play' && { left: 75 }, menu === 'favorites' && { left: 112 }, menu === 'go' && { left: 174 }, menu === 'help' && { left: 202 }]}> 
    {menu === 'file' && <><Entry text={es ? 'Abrir…' : 'Open…'} keyText="Ctrl+O" onPress={openFiles} /><Entry text={es ? 'Abrir URL…' : 'Open URL…'} keyText="Ctrl+U" disabled /><Entry text={es ? 'Cerrar' : 'Close'} keyText="Ctrl+W" disabled={!current} onPress={close} /><Rule /><Entry text={es ? 'Guardar como…' : 'Save As…'} disabled /><Rule /><Entry text={es ? 'Propiedades' : 'Properties'} disabled={!current} onPress={() => { setMenu(null); setDialog('properties'); }} /></>}
    {menu === 'view' && <ScrollView
      bounces={false}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      showsVerticalScrollIndicator
      style={[s.viewMenuScroll, { maxHeight: Math.max(90, playerHeight - 34) }]}
    ><Entry text={es ? 'Estándar' : 'Standard'} checked /><Entry text={es ? 'Compacta' : 'Compact'} disabled /><Entry text={es ? 'Mínima' : 'Minimal'} disabled /><Rule /><Entry text={es ? 'Video: orientación normal' : 'Video: Normal orientation'} checked={videoRotation === 0} disabled={kind !== 'video'} onPress={() => rotateVideo(0)} /><Entry text={es ? 'Video: girar 90° a la derecha' : 'Video: Rotate 90° right'} checked={videoRotation === 90} disabled={kind !== 'video'} onPress={() => rotateVideo(90)} /><Entry text={es ? 'Video: girar 180°' : 'Video: Rotate 180°'} checked={videoRotation === 180} disabled={kind !== 'video'} onPress={() => rotateVideo(180)} /><Entry text={es ? 'Video: girar 90° a la izquierda' : 'Video: Rotate 90° left'} checked={videoRotation === 270} disabled={kind !== 'video'} onPress={() => rotateVideo(270)} /><Rule /><Entry text={es ? 'Visualización: Fractal' : 'Visualization: Fractal'} checked={visualization === 'fractal'} onPress={() => { setMediaVisualization('fractal'); setMenu(null); }} /><Entry text={es ? 'Visualización: Alchemy 1' : 'Visualization: Alchemy 1'} checked={visualization === 'alchemy'} onPress={() => { setMediaVisualization('alchemy'); setMenu(null); }} /><Entry text={es ? 'Visualización: Alchemy 2' : 'Visualization: Alchemy 2'} checked={visualization === 'alchemy2'} onPress={() => { setMediaVisualization('alchemy2'); setMenu(null); }} /><Entry text={es ? 'Visualización: Warlock' : 'Visualization: Warlock'} checked={visualization === 'warlock'} onPress={() => { setMediaVisualization('warlock'); setMenu(null); }} /><Entry text={es ? 'Visualización: Vision' : 'Visualization: Vision'} checked={visualization === 'vision'} onPress={() => { setMediaVisualization('vision'); setMenu(null); }} /><Entry text={es ? 'Sin visualización' : 'No visualization'} checked={visualization === 'none'} onPress={() => { setMediaVisualization('none'); setMenu(null); }} /><Rule /><Entry text={es ? 'Barra de navegación' : 'Navigation Bar'} checked={visible.nav} onPress={() => flip('nav')} /><Entry text={es ? 'Controles' : 'Controls'} checked={visible.controls} onPress={() => flip('controls')} /><Entry text={es ? 'Pantalla' : 'Display'} checked={visible.display} onPress={() => flip('display')} /><Entry text={es ? 'Barra de estado' : 'Status Bar'} checked={visible.status} onPress={() => flip('status')} /></ScrollView>}
    {menu === 'play' && <><Entry text={displayedPlaying ? (es ? 'Pausa' : 'Pause') : (es ? 'Reproducir' : 'Play')} keyText="Ctrl+P" onPress={toggle} /><Entry text={es ? 'Detener' : 'Stop'} keyText="Ctrl+S" disabled={!remoteActive && !current} onPress={stop} /><Rule /><Entry text={es ? 'Saltar atrás' : 'Skip Back'} disabled={!remoteActive && !current} onPress={previous} /><Entry text={es ? 'Saltar adelante' : 'Skip Forward'} disabled={!remoteActive && !current} onPress={next} /><Entry text={es ? 'Retroceder' : 'Rewind'} disabled={!remoteActive && !current} onPress={() => seek(displayedTime - 15)} /><Entry text={es ? 'Adelantar' : 'Fast Forward'} disabled={!remoteActive && !current} onPress={() => seek(displayedTime + 15)} /><Rule /><Entry text={muted ? (es ? 'Activar sonido' : 'Unmute') : (es ? 'Silencio' : 'Mute')} onPress={() => setSystemVolume({ muted: !muted })} /></>}
    {menu === 'favorites' && <><Entry text={es ? 'Agregar a Favoritos…' : 'Add to Favorites…'} disabled={!current} onPress={addFavorite} /><Entry text={es ? 'Organizar Favoritos…' : 'Organize Favorites…'} disabled={!favorites.length} onPress={() => { setFavorites([]); setMenu(null); }} />{favorites.length > 0 && <Rule />}{favorites.map((f) => <Entry key={f.uri} text={f.name} onPress={() => { load([f]); setMenu(null); }} />)}</>}
    {menu === 'go' && <><Entry text={es ? 'Guía multimedia' : 'Media Guide'} onPress={() => go('browser')} /><Entry text={es ? 'Música' : 'Music'} onPress={() => go('files')} /><Entry text="Radio" onPress={() => go('browser')} /><Rule /><Entry text="Apple Music Remote" checked={remoteActive} onPress={remoteActive ? disconnectAppleMusic : () => void connectAppleMusic()} /></>}
    {menu === 'help' && <><Entry text={es ? 'Temas de Ayuda' : 'Help Topics'} onPress={() => { setMenu(null); setMessage(es ? 'Archivo > Abrir selecciona medios del disco C: virtual.' : 'File > Open selects media from the virtual C: drive.'); }} /><Rule /><Entry text={es ? 'Acerca de Windows Media Player' : 'About Windows Media Player'} onPress={() => { setMenu(null); setDialog('about'); }} /></>}
  </View>;

  return <View onLayout={(event) => setPlayerHeight(event.nativeEvent.layout.height)} style={s.player}>
    <View style={s.menuBar}>{(['file', 'view', 'play', 'favorites', 'go', 'help'] as Menu[]).map((name) => <SoundPressable key={name} onPress={() => setMenu((m) => m === name ? null : name)} style={[s.menuButton, menu === name && s.menuPressed]}><Text style={s.menuText}>{({ file: es ? 'Archivo' : 'File', view: es ? 'Ver' : 'View', play: es ? 'Reproducir' : 'Play', favorites: es ? 'Favoritos' : 'Favorites', go: 'Go', help: es ? 'Ayuda' : 'Help' })[name]}</Text></SoundPressable>)}{drop}</View>
    {visible.nav && <View style={s.nav}><Button text="<" onPress={previous} disabled={!remoteActive && !current} /><Button text=">" onPress={next} disabled={!remoteActive && !current} /><View style={{ flex: 1 }} /><SoundPressable onPress={() => go('browser')}><Text style={s.navText}>Radio</Text></SoundPressable><SoundPressable onPress={() => go('files')}><Text style={s.navText}>{es ? 'Música' : 'Music'}</Text></SoundPressable><SoundPressable onPress={() => go('browser')}><Text style={s.navText}>{es ? 'Guía multimedia' : 'Media Guide'}</Text></SoundPressable></View>}
    {visible.display && <View onLayout={(event) => { const measured = event.nativeEvent.layout; const width = Math.max(0, measured.width - 10), height = Math.max(0, measured.height - 10); if (width !== videoViewport.width || height !== videoViewport.height) setVideoViewport({ width, height }); }} style={s.screen}>{remoteActive ? <View style={s.remoteDisplay}>{appleMusic.artworkDataUrl ? <Image source={{ uri: appleMusic.artworkDataUrl }} style={s.remoteArtwork} /> : <Splash />}<View style={s.remoteMeta}><Text style={s.playState}>{appleMusic.playing ? (es ? 'APPLE MUSIC · REPRODUCIENDO' : 'APPLE MUSIC · NOW PLAYING') : 'APPLE MUSIC · PAUSED'}</Text><Text numberOfLines={2} style={s.track}>{appleMusic.title || (es ? 'Sin canción activa' : 'No active track')}</Text>{Boolean(appleMusic.artist) && <Text numberOfLines={1} style={s.remoteArtist}>{appleMusic.artist}</Text>}{Boolean(appleMusic.album) && <Text numberOfLines={1} style={s.remoteAlbum}>{appleMusic.album}</Text>}</View></View> : current?.kind === 'video' ? <VideoView player={video} nativeControls={false} contentFit="contain" playsInline allowsPictureInPicture={false} style={videoStyle} /> : current && visualization === 'fractal' ? <FractalVisualizer bands={visualBands} energy={sampleEnergy} active={playing} name={current.name} position={`${clock(time)} / ${clock(duration)}`} /> : current && visualization === 'alchemy' ? <AlchemyVisualizer bands={visualBands} energy={sampleEnergy} active={playing} name={current.name} position={`${clock(time)} / ${clock(duration)}`} /> : current && visualization === 'alchemy2' ? <Alchemy2Visualizer bands={visualBands} energy={sampleEnergy} features={audioFeatures} active={playing} name={current.name} position={`${clock(time)} / ${clock(duration)}`} /> : current && visualization === 'warlock' ? <WarlockVisualizer bands={visualBands} energy={sampleEnergy} active={playing} name={current.name} position={`${clock(time)} / ${clock(duration)}`} /> : current && visualization === 'vision' ? <VisionVisualizer bands={visualBands} energy={sampleEnergy} features={audioFeatures} active={playing} name={current.name} position={`${clock(time)} / ${clock(duration)}`} /> : current ? <><Text style={s.playState}>{playing ? (es ? 'REPRODUCIENDO' : 'NOW PLAYING') : (es ? 'PAUSADO' : 'PAUSED')}</Text><Text numberOfLines={2} style={s.track}>{current.name}</Text><Text style={s.count}>{index + 1} / {items.length}</Text></> : <Splash />}</View>}
    {items.length > 1 && <ScrollView horizontal style={s.playlist}>{items.map((item, i) => <SoundPressable key={`${item.uri}-${i}`} onPress={() => select(i)} style={[s.trackTab, i === index && s.trackActive]}><Text numberOfLines={1} style={s.trackTabText}>{i + 1}. {item.name}</Text></SoundPressable>)}</ScrollView>}
    {visible.controls && <><SoundPressable onLayout={(e) => setProgressWidth(e.nativeEvent.layout.width)} onPress={(e) => progressWidth && seek(e.nativeEvent.locationX / progressWidth * displayedDuration)} style={s.seek}><View style={[s.seekFill, { width: `${displayedDuration ? displayedTime / displayedDuration * 100 : 0}%` }]} /></SoundPressable><View style={s.transport}><View style={s.controls}><Button text={displayedPlaying ? 'II' : '>'} onPress={toggle} /><Button text="[]" onPress={stop} disabled={!remoteActive && !current} /><View style={s.controlRule} /><Button text="|<" onPress={previous} disabled={!remoteActive && !current} /><Button text="<<" onPress={() => seek(displayedTime - 15)} disabled={!remoteActive && !current} /><Button text=">>" onPress={() => seek(displayedTime + 15)} disabled={!remoteActive && !current} /><Button text=">|" onPress={next} disabled={!remoteActive && items.length < 2} /></View><Text style={s.time}>{clock(displayedTime)} / {clock(displayedDuration)}</Text></View><View style={s.volumeRow}><SoundPressable onPress={() => setSystemVolume({ muted: !muted })}><Text style={s.volLabel}>{muted ? 'MUTE' : 'VOL'}</Text></SoundPressable><SoundPressable onLayout={(e) => setVolumeWidth(e.nativeEvent.layout.width)} onPress={(e) => volumeWidth && setSystemVolume({ level: e.nativeEvent.locationX / volumeWidth, muted: false })} style={s.volume}><View style={[s.volumeFill, { width: `${muted ? 0 : volume * 100}%` }]} /><View style={[s.thumb, { left: `${muted ? 0 : volume * 100}%` }]} /></SoundPressable></View></>}
    {visible.status && <View style={s.status}><Text numberOfLines={1} style={s.statusText}>{message || (current ? `${current.kind.toUpperCase()} · ${current.name}` : getBurningOneAnomaly().illuminated ? 'NO TRACK / STILL PLAYING' : es ? 'Listo' : 'Ready')}</Text></View>}
    <VirtualFilePicker visible={filePickerOpen} language={language} title={es ? 'Abrir archivo(s)' : 'Open file(s)'} extensions={['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.mp4', '.mov', '.m4v', '.webm', '.avi']} multiple onCancel={() => setFilePickerOpen(false)} onPickMany={(picked) => { setFilePickerOpen(false); load(picked.map((item) => ({ ...item, kind: mediaKind(item.name) }))); }} />
    {dialog && <View style={s.shade}><View style={s.dialog}><View style={s.dialogTitle}><Text style={s.dialogTitleText}>{dialog === 'about' ? 'Windows Media Player' : (es ? 'Propiedades' : 'Properties')}</Text></View>{dialog === 'about' ? <><Splash /><Text style={s.dialogCopy}>Panes98 Plus! Edition</Text></> : <Text style={s.dialogCopy}>{current?.name}{`\n`}{kind?.toUpperCase()}{`\n`}{clock(duration)}</Text>}<SoundPressable onPress={() => setDialog(null)} style={s.ok}><Text style={s.okText}>OK</Text></SoundPressable></View></View>}
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const s = StyleSheet.create({
  player: { flex: 1, minHeight: 250, padding: 3, gap: 3, backgroundColor: '#c0c0c0' }, menuBar: { zIndex: 20, height: 23, flexDirection: 'row' }, menuButton: { justifyContent: 'center', paddingHorizontal: 7 }, menuPressed: { ...inset }, menuText: { fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline' }, dropdown: { ...raised, position: 'absolute', zIndex: 100, elevation: 100, left: 0, top: 22, minWidth: 205, padding: 2, backgroundColor: '#c0c0c0' }, viewMenuScroll: { flexGrow: 0 }, entry: { minHeight: 23, flexDirection: 'row', alignItems: 'center', paddingRight: 8 }, entryHot: { backgroundColor: '#000080' }, tick: { width: 25, height: 18, alignItems: 'center', justifyContent: 'center' }, checkMark: { width: 14, height: 12 }, checkShort: { position: 'absolute', left: 1, top: 6, width: 6, height: 2, backgroundColor: '#111', transform: [{ rotate: '45deg' }] }, checkLong: { position: 'absolute', left: 5, top: 4, width: 10, height: 2, backgroundColor: '#111', transform: [{ rotate: '-48deg' }] }, entryText: { flex: 1, fontFamily: 'MSW98UI', fontSize: 10 }, keyText: { marginLeft: 12, fontFamily: 'MSW98UI', fontSize: 9 }, dim: { color: '#808080' }, rule: { height: 2, marginVertical: 2, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' },
  nav: { height: 32, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 3, borderBottomWidth: 1, borderBottomColor: '#808080' }, navText: { fontFamily: 'MSW98UI', fontSize: 9 }, screen: { ...inset, flex: 1, minHeight: 125, alignItems: 'center', justifyContent: 'center', padding: 3, backgroundColor: '#000', overflow: 'hidden' }, video: { width: '100%', height: '100%' },
  fractalRoot: { position: 'relative', width: '100%', height: '100%', minHeight: 118, overflow: 'hidden', backgroundColor: '#000' }, fractalWeb: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#000' }, fractalCaption: { position: 'absolute', left: 5, right: 5, bottom: 2, flexDirection: 'row', justifyContent: 'space-between', gap: 6 }, fractalTrack: { flex: 1, color: '#d4e5f2', fontFamily: 'MSW98UI', fontSize: 8, textShadowColor: '#000', textShadowRadius: 3 }, fractalTime: { color: '#b1c5d4', fontFamily: 'MSW98UI', fontSize: 8, textShadowColor: '#000', textShadowRadius: 3 }, fractalName: { position: 'absolute', top: 3, right: 5, color: '#d8e7f4', opacity: 0.85, fontFamily: 'MSW98UIBold', fontSize: 7, letterSpacing: 1, textShadowColor: '#000', textShadowRadius: 3 },
  alchemy: { position: 'relative', width: '100%', height: '100%', minHeight: 118, justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: '#000' }, alchemyBars: { position: 'absolute', left: '5%', right: '5%', top: '5%', bottom: '17%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' }, alchemyColumn: { flex: 1, height: '100%', maxWidth: 15, alignItems: 'center', justifyContent: 'flex-end' }, alchemyFlame: { width: '88%', minWidth: 2, borderTopLeftRadius: 5, borderTopRightRadius: 5, shadowColor: '#36eaff', shadowOpacity: 0.75, shadowRadius: 4 }, alchemyReflection: { width: '58%', maxHeight: 13, backgroundColor: '#3420a5', transform: [{ scaleY: -1 }], shadowColor: '#006cff', shadowOpacity: 0.6, shadowRadius: 3 }, alchemyHorizon: { position: 'absolute', left: '4%', right: '4%', bottom: '16%', height: 1, backgroundColor: '#312372', shadowColor: '#18cfff', shadowOpacity: 0.8, shadowRadius: 3 }, alchemyHalo: { position: 'absolute', left: '36%', bottom: '31%', width: '28%', aspectRatio: 1, borderWidth: 8, borderColor: '#1acfff', backgroundColor: '#2410aa' }, alchemyCaption: { position: 'absolute', left: 5, right: 5, bottom: 2, flexDirection: 'row', justifyContent: 'space-between', gap: 6 }, alchemyTrack: { flex: 1, color: '#b8d9ef', fontFamily: 'MSW98UI', fontSize: 8 }, alchemyTime: { color: '#89a6bb', fontFamily: 'MSW98UI', fontSize: 8 }, alchemyName: { position: 'absolute', top: 3, right: 5, color: '#97a9c0', opacity: 0.7, fontFamily: 'MSW98UIBold', fontSize: 7, letterSpacing: 1 },
  splash: { width: 205, height: 130, alignItems: 'center', justifyContent: 'center' }, frame: { position: 'absolute', width: 76, height: 62, borderWidth: 7 }, red: { left: 9, top: 49, borderColor: '#ef4a27' }, green: { left: 49, top: 29, borderColor: '#69bf42' }, blue: { left: 29, top: 69, borderColor: '#267dcc' }, yellow: { left: 91, top: 13, borderColor: '#edc51e' }, flag: { position: 'absolute', left: 91, top: 29, width: 53, height: 49, padding: 7, flexDirection: 'row', flexWrap: 'wrap', gap: 2, backgroundColor: '#fff', transform: [{ skewY: '-8deg' }] }, tile: { width: 18, height: 15 }, splashText: { position: 'absolute', left: 73, top: 75, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 20, lineHeight: 18 }, playState: { color: '#73b8e8', fontFamily: 'MSW98UIBold', fontSize: 10 }, track: { marginTop: 6, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 14, textAlign: 'center' }, count: { color: '#aaa', fontFamily: 'MSW98UI', fontSize: 9 },
  remoteDisplay: { width: '100%', height: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 8 }, remoteArtwork: { width: 104, height: 104, resizeMode: 'cover', borderWidth: 1, borderColor: '#808080' }, remoteMeta: { flex: 1, maxWidth: 360, alignItems: 'flex-start' }, remoteArtist: { marginTop: 5, color: '#d8d8d8', fontFamily: 'MSW98UI', fontSize: 10 }, remoteAlbum: { marginTop: 2, color: '#8ca8bb', fontFamily: 'MSW98UI', fontSize: 9 },
  playlist: { maxHeight: 24, flexGrow: 0 }, trackTab: { ...raised, maxWidth: 150, paddingHorizontal: 5, justifyContent: 'center', backgroundColor: '#c0c0c0' }, trackActive: { ...inset }, trackTabText: { fontFamily: 'MSW98UI', fontSize: 9 }, seek: { ...inset, height: 8, padding: 1, backgroundColor: '#111' }, seekFill: { height: '100%', backgroundColor: '#000080' }, transport: { minHeight: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, controls: { flexDirection: 'row', gap: 2 }, button: { ...raised, width: 25, height: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, buttonText: { fontFamily: 'MSW98UIBold', fontSize: 9 }, disabled: { opacity: 0.35 }, controlRule: { width: 2, marginHorizontal: 2, borderLeftWidth: 1, borderLeftColor: '#808080', borderRightWidth: 1, borderRightColor: '#fff' }, time: { fontFamily: 'MSW98UI', fontSize: 9 }, volumeRow: { height: 23, flexDirection: 'row', alignItems: 'center', gap: 5 }, volLabel: { width: 32, fontFamily: 'MSW98UIBold', fontSize: 8 }, volume: { ...inset, flex: 1, height: 16, justifyContent: 'center', padding: 2 }, volumeFill: { height: 3, backgroundColor: '#000080' }, thumb: { ...raised, position: 'absolute', top: 0, width: 9, height: 14, marginLeft: -4, backgroundColor: '#c0c0c0' }, status: { ...inset, height: 19, justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#111' }, statusText: { color: '#fff', fontFamily: 'MSW98UI', fontSize: 9 },
  shade: { position: 'absolute', zIndex: 200, elevation: 200, top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0005' }, dialog: { ...raised, width: 260, minHeight: 150, alignItems: 'center', padding: 4, backgroundColor: '#c0c0c0' }, dialogTitle: { alignSelf: 'stretch', height: 24, justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#000080' }, dialogTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, dialogCopy: { marginVertical: 8, fontFamily: 'MSW98UI', fontSize: 10, textAlign: 'center' }, ok: { ...raised, minWidth: 70, alignItems: 'center', padding: 5, backgroundColor: '#c0c0c0' }, okText: { fontFamily: 'MSW98UIBold', fontSize: 9 },
});


