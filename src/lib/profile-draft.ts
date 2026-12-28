import type { Profile } from '../shared/account.ts';

type ProfileFields = Pick<Profile, 'name' | 'image'>;

// Accept fresh server values only for fields the user has not edited locally.
export function reconcileProfileDraft(
  saved: ProfileFields,
  draft: ProfileFields,
  incoming: ProfileFields,
): ProfileFields {
  return {
    name: draft.name === saved.name ? incoming.name : draft.name,
    image: draft.image === saved.image ? incoming.image : draft.image,
  };
}
