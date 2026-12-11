import { AuthShell } from '@/components/auth/auth-shell';
import { SocialCompleteForm } from './form';

export default function SocialPage() {
  return <AuthShell eyebrow="Galerie der Zeit" titel="Подтверждение входа"><SocialCompleteForm/></AuthShell>;
}
