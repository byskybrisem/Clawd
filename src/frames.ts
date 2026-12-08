// scripts/build_assets.py tarafından üretildi; elle düzenleme.
import { ImageSourcePropType } from 'react-native';
import { ClawdState } from './states';

export const FRAMES: Record<ClawdState, ImageSourcePropType[]> = {
  working: [
    require('../assets/clawd/clawd-working-00.png'),
    require('../assets/clawd/clawd-working-01.png'),
    require('../assets/clawd/clawd-working-02.png'),
    require('../assets/clawd/clawd-working-03.png'),
    require('../assets/clawd/clawd-working-04.png'),
    require('../assets/clawd/clawd-working-05.png'),
    require('../assets/clawd/clawd-working-06.png'),
    require('../assets/clawd/clawd-working-07.png'),
    require('../assets/clawd/clawd-working-08.png'),
    require('../assets/clawd/clawd-working-09.png'),
  ],
  waiting: [
    require('../assets/clawd/clawd-waiting-00.png'),
    require('../assets/clawd/clawd-waiting-01.png'),
    require('../assets/clawd/clawd-waiting-02.png'),
    require('../assets/clawd/clawd-waiting-03.png'),
    require('../assets/clawd/clawd-waiting-04.png'),
    require('../assets/clawd/clawd-waiting-05.png'),
    require('../assets/clawd/clawd-waiting-06.png'),
    require('../assets/clawd/clawd-waiting-07.png'),
  ],
  sleeping: [
    require('../assets/clawd/clawd-sleeping-00.png'),
  ],
  missed: [
    require('../assets/clawd/clawd-missed-00.png'),
  ],
  sad: [
    require('../assets/clawd/clawd-sad-00.png'),
  ],
  question: [
    require('../assets/clawd/clawd-question-00.png'),
  ],
};

export const FRAME_MS: Record<ClawdState, number> = {working: 80, waiting: 220, sleeping: 1000, missed: 1000, sad: 1000, question: 1000};
