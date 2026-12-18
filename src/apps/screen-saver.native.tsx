import { SoundPressable } from '../components/sound-pressable';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

function fractalHtml(width: number, height: number) {
  const aspect = Math.max(1, width / Math.max(1, height));
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>*{box-sizing:border-box}html,body,canvas{margin:0;width:100%;height:100%;overflow:hidden;background:#000}canvas{image-rendering:pixelated}</style></head><body><canvas id="f"></canvas><script>
  const c=document.getElementById('f'),x=c.getContext('2d',{alpha:false});
  const W=${Math.min(180, Math.max(112, Math.round(width / 6)))},H=${Math.min(120, Math.max(72, Math.round(height / 6)))};
  c.width=W;c.height=H;const image=x.createImageData(W,H),p=image.data;
  const aspect=${aspect.toFixed(4)};let frame=0,dir=1;
  function palette(i,max,shift){if(i>=max)return[0,0,0];const t=i/max;return[Math.floor(18+215*(.5+.5*Math.sin(6.283*(t*2.2+shift)))),Math.floor(12+175*(.5+.5*Math.sin(6.283*(t*1.4+shift+.33)))),Math.floor(32+220*(.5+.5*Math.sin(6.283*(t*1.8+shift+.67))))]}
  function draw(){const phase=frame*.008;const zoom=Math.pow(1.012,frame);const span=3.15/zoom;const max=Math.min(92,48+Math.floor(frame/18));let k=0;
    for(let py=0;py<H;py++){const ci=-.743643887037151+((py/H)-.5)*span;
      for(let px=0;px<W;px++){const cr=.13182590420533+((px/W)-.5)*span*aspect;let zr=0,zi=0,i=0;
        while(zr*zr+zi*zi<=4&&i<max){const nr=zr*zr-zi*zi+cr;zi=2*zr*zi+ci;zr=nr;i++}
        if(i<max){const smooth=i+1-Math.log2(Math.log2(Math.max(2,zr*zr+zi*zi)));const rgb=palette(smooth,max,phase);p[k++]=rgb[0];p[k++]=rgb[1];p[k++]=rgb[2];p[k++]=255}else{p[k++]=0;p[k++]=0;p[k++]=6;p[k++]=255}
      }}x.putImageData(image,0,0);frame+=dir;if(frame>205)dir=-1;if(frame<0){frame=0;dir=1}}
  draw();setInterval(draw,160);
  </script></body></html>`;
}

export function ScreenSaver({ width, height, onDismiss }: { width: number; height: number; onDismiss: () => void }) {
  const html = useMemo(() => fractalHtml(width, height), [height, width]);
  return <View style={styles.root}>
    <WebView pointerEvents="none" source={{ html }} originWhitelist={['*']} scrollEnabled={false} javaScriptEnabled style={styles.web} />
    <View pointerEvents="none" style={styles.badge}><Text style={styles.title}>MANDELBROT.EXE</Text><Text style={styles.subtitle}>Panes98 Plus! fractal generator</Text></View>
    <SoundPressable accessibilityRole="button" accessibilityLabel="Dismiss screen saver" onPress={onDismiss} style={styles.dismissArea}><Text style={styles.dismiss}>Move or tap to return to Panes98 Plus!</Text></SoundPressable>
  </View>;
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 5000, elevation: 5000, overflow: 'hidden', backgroundColor: '#000' },
  web: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#000' },
  dismissArea: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 9 },
  dismiss: { color: '#aaa', fontFamily: 'MSW98UI', fontSize: 8, textShadowColor: '#000', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
  badge: { position: 'absolute', left: 9, top: 9, paddingHorizontal: 7, paddingVertical: 5, backgroundColor: 'rgba(0,0,0,.58)', borderWidth: 1, borderColor: '#777' },
  title: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, subtitle: { color: '#c0c0c0', fontFamily: 'MSW98UI', fontSize: 7, marginTop: 2 },
});
