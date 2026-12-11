import type { Transition } from 'motion/react';

export const SPRING_BOUNCY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 22,
  mass: 0.85,
};

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 500,
  damping: 28,
  mass: 0.75,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 24,
  mass: 0.9,
};
