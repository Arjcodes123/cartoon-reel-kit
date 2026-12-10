import React from 'react';
import {Composition} from 'remotion';
import {ReelEp} from './reel/ReelEp';

export const FPS = 30;

// One vertical composition (1080 x 1920). tools/make_reel.py writes the props (shots, captions, duration).
export const Root: React.FC = () => (
  <Composition
    id="Reel"
    component={ReelEp as any}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={90}
    defaultProps={{duration: 3, shots: [], subs: []} as any}
    calculateMetadata={({props}: {props: any}) => ({
      durationInFrames: Math.ceil(props.duration * FPS),
    })}
  />
);
