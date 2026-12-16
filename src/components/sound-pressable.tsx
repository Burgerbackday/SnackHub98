import { useEffect, useRef } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type View } from 'react-native';
import { playSystemSound } from '../lib/system-sounds';
import { registerVirtualMouseTarget } from '../lib/virtual-mouse';

export type SoundPressableProps = PressableProps & { soundDisabled?: boolean };

export function SoundPressable({ onPress, disabled, soundDisabled, ...props }: SoundPressableProps) {
  const view = useRef<View>(null);
  const pressRef = useRef(onPress);
  const disabledRef = useRef(disabled);
  const soundDisabledRef = useRef(soundDisabled);

  useEffect(() => {
    pressRef.current = onPress;
    disabledRef.current = disabled;
    soundDisabledRef.current = soundDisabled;
  });

  useEffect(() => {
    const unregister = registerVirtualMouseTarget({
    disabled: () => !!disabledRef.current || !pressRef.current,
    measure: () => new Promise((resolve) => {
      const node = view.current;
      if (!node) { resolve(null); return; }
      node.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
    }),
    press: ({ pageX, pageY, locationX, locationY }) => {
      const handler = pressRef.current;
      if (!handler || disabledRef.current) return;
      if (!soundDisabledRef.current) void playSystemSound('click');
      handler({
        nativeEvent: { pageX, pageY, locationX, locationY },
        currentTarget: 0,
        target: 0,
        bubbles: false,
        cancelable: true,
        defaultPrevented: false,
        eventPhase: 3,
        isDefaultPrevented: () => false,
        isPropagationStopped: () => false,
        persist: () => undefined,
        preventDefault: () => undefined,
        stopPropagation: () => undefined,
        timeStamp: Date.now(),
        type: 'press',
      } as unknown as GestureResponderEvent);
    },
    });
    return () => { unregister(); };
  }, []);

  return <Pressable
    ref={view}
    {...props}
    disabled={disabled}
    onPress={onPress ? (event) => {
      if (!disabled && !soundDisabled) void playSystemSound('click');
      onPress(event);
    } : undefined}
  />;
}
