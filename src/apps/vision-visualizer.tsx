import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

export type VisionAudioFeatures = {
  left: number[];
  right: number[];
  centroid: number;
  tone: number;
  stereo: number;
  balance: number;
  rise: number;
  onset: number;
  vocal: number;
  percussion: number;
};

export type VisionVisualizerProps = {
  bands: number[];
  energy: number;
  features: VisionAudioFeatures;
  active: boolean;
  name: string;
  position: string;
};

const HTML_CONTENT = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>*{box-sizing:border-box}html,body,canvas{margin:0;width:100%;height:100%;overflow:hidden;background:#050508}canvas{display:block}</style></head><body><canvas id="canvas"></canvas><script>
const canvas=document.getElementById('canvas'),ctx=canvas.getContext('2d',{alpha:false}),feedback=document.createElement('canvas'),feedbackContext=feedback.getContext('2d');
function resize(){const ratio=Math.max(.2,window.innerHeight/Math.max(1,window.innerWidth));canvas.width=Math.min(640,Math.max(180,window.innerWidth));canvas.height=Math.min(420,Math.max(110,canvas.width*ratio));feedback.width=canvas.width;feedback.height=canvas.height;ctx.fillStyle='#050508';ctx.fillRect(0,0,canvas.width,canvas.height)}
window.addEventListener('resize',resize);resize();
const emptyFeatures={left:Array(28).fill(0),right:Array(28).fill(0),centroid:0,tone:0,stereo:0,balance:0,rise:0,onset:0,vocal:0,percussion:0};
let target={energy:0,active:false,name:'',bands:Array(28).fill(0),features:emptyFeatures},current={energy:0,left:Array(28).fill(0),right:Array(28).fill(0),centroid:0,tone:0,rise:0,onsetPulse:0},seedHue=0,trackName='',rotAngle=0;
function trackSeed(name,bands){let hash=2166136261>>>0;const fingerprint=name+'|'+bands.filter((_,i)=>i%3===0).map(v=>Math.round(v*15)).join('');for(let i=0;i<fingerprint.length;i++){hash^=fingerprint.charCodeAt(i);hash=Math.imul(hash,16777619)>>>0}return hash%360}
window.setAudioFrame=function(data){target=data;if(data.active&&data.name!==trackName){trackName=data.name;seedHue=trackSeed(data.name,data.bands||[]);ctx.fillStyle='#050508';ctx.fillRect(0,0,canvas.width,canvas.height)}if(data.active&&data.features&&data.features.onset>.5)current.onsetPulse=1};
const lerp=(start,end,amount)=>(1-amount)*start+amount*end;
function drawQuadrant(values,isLeft,w,h){ctx.beginPath();for(let i=0;i<values.length;i++){const value=values[i]||0,radius=value*Math.min(w,h)*.4+current.onsetPulse*15,angle=i/Math.max(1,values.length)*Math.PI*.5,x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}const hue=(seedHue+current.tone*120+(isLeft?0:180))%360,saturation=50+current.centroid*50;ctx.strokeStyle='hsl('+hue+','+saturation+'%,60%)';ctx.lineWidth=2+current.energy*4+current.onsetPulse*3;ctx.stroke()}
function loop(){requestAnimationFrame(loop);const w=canvas.width,h=canvas.height,cx=w/2,cy=h/2,features=target.features||emptyFeatures;current.energy=lerp(current.energy,target.active?target.energy:0,.1);current.centroid=lerp(current.centroid,features.centroid||0,.05);current.tone=lerp(current.tone,features.tone||0,.05);current.rise=lerp(current.rise,features.rise||0,.1);current.onsetPulse=lerp(current.onsetPulse,0,.08);for(let i=0;i<28;i++){current.left[i]=lerp(current.left[i],target.active&&features.left?features.left[i]||0:0,.2);current.right[i]=lerp(current.right[i],target.active&&features.right?features.right[i]||0:0,.2)}
feedbackContext.globalAlpha=1;feedbackContext.globalCompositeOperation='copy';feedbackContext.drawImage(canvas,0,0);const zoom=1.01+(current.rise>0?current.rise*.03:0);ctx.save();ctx.translate(cx,cy);rotAngle+=.005+current.energy*.01;ctx.rotate(current.energy*.02*Math.sin(rotAngle));ctx.scale(zoom,zoom);ctx.translate(-cx,-cy);ctx.globalAlpha=.85-current.onsetPulse*.15;ctx.drawImage(feedback,0,0);ctx.restore();ctx.globalAlpha=.15;ctx.fillStyle='#050508';ctx.fillRect(0,0,w,h);if(current.energy<.01&&!target.active){ctx.globalAlpha=1;return}
ctx.globalAlpha=1;ctx.globalCompositeOperation='screen';ctx.save();ctx.translate(cx,cy);ctx.rotate(rotAngle);drawQuadrant(current.left,true,w,h);ctx.scale(-1,-1);drawQuadrant(current.left,true,w,h);ctx.scale(-1,1);drawQuadrant(current.right,false,w,h);ctx.scale(-1,-1);drawQuadrant(current.right,false,w,h);ctx.restore();if(current.onsetPulse>.05){ctx.beginPath();ctx.arc(cx,cy,current.onsetPulse*w*.1,0,Math.PI*2);ctx.fillStyle='hsla('+seedHue+',80%,70%,'+(current.onsetPulse*.5)+')';ctx.fill()}ctx.globalCompositeOperation='source-over'}
requestAnimationFrame(loop);
</script></body></html>`;

export function VisionVisualizer({ bands, energy, features, active, name, position }: VisionVisualizerProps) {
  const webView = useRef<WebView>(null);
  const lastUpdate = useRef(0);

  useEffect(() => {
    const now = Date.now();
    if (now - lastUpdate.current < 70 && active) return;
    const payload = JSON.stringify({ bands, energy, features, active, name });
    webView.current?.injectJavaScript(`window.setAudioFrame&&window.setAudioFrame(${payload});true;`);
    lastUpdate.current = now;
  }, [active, bands, energy, features, name]);

  return <View style={styles.root}>
    <WebView ref={webView} pointerEvents="none" originWhitelist={['*']} source={{ html: HTML_CONTENT }} scrollEnabled={false} bounces={false} javaScriptEnabled style={styles.webView} />
    <View pointerEvents="none" style={styles.caption}><Text numberOfLines={1} style={styles.track}>{name}</Text><Text style={styles.time}>{position}</Text></View>
    <Text pointerEvents="none" style={styles.name}>VISION · {active ? 'FOURIER LIVE' : 'PAUSED'}</Text>
  </View>;
}

const styles = StyleSheet.create({
  root: { position: 'relative', width: '100%', height: '100%', minHeight: 118, overflow: 'hidden', backgroundColor: '#000' },
  webView: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#000' },
  caption: { position: 'absolute', left: 5, right: 5, bottom: 2, flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  track: { flex: 1, color: '#d4e5f2', fontFamily: 'MSW98UI', fontSize: 8, textShadowColor: '#000', textShadowRadius: 3 },
  time: { color: '#b1c5d4', fontFamily: 'MSW98UI', fontSize: 8, textShadowColor: '#000', textShadowRadius: 3 },
  name: { position: 'absolute', top: 3, right: 5, color: '#d8e7f4', opacity: .85, fontFamily: 'MSW98UIBold', fontSize: 7, letterSpacing: 1, textShadowColor: '#000', textShadowRadius: 3 },
});
