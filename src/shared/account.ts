export const avatars = [
  '/images/escape-coast.jpg',
  '/images/escape-bay.jpg',
  '/images/escape-town.jpg',
  '/images/escape-forest.jpg',
] as const;
export type Profile = {
  name: string;
  email: string;
  verified: boolean;
  mail: boolean;
  image: string | null;
  sessions: { id: string; device: string; current: boolean; created: string; expires: string }[];
};
