import type { WizardView } from '@/server/services/wizard-service';
import type { Credentials, UiMessage } from './api';

export interface StepProps {
  credentials: Credentials;
  wizard: WizardView;
  refresh: () => Promise<void>;
  notify: (message: UiMessage | null) => void;
}
