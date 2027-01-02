import { forwardRef } from 'react';
import wand from '../assets/wand.svg';
import './wand.sass';

/**
 * Rests where a beat begins. To move it, set `style.transform` through the ref:
 * it changes every frame, which is too often for React to render.
 */
export const Wand = forwardRef<HTMLImageElement>((_props, ref) => (
  <img ref={ref} src={wand} alt="" className="wand" />
));

Wand.displayName = 'Wand';
