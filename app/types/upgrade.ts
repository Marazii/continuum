export interface UpgradePromptProps {
  requiredTier: 'personal' | 'pro' | 'enterprise';
  featureName: string;
  onDismiss: () => void;
  onUpgrade?: () => void;
}

export interface UpgradePageProps {
  currentTier: 'free' | 'personal' | 'pro' | 'enterprise';
}