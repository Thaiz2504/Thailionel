export type TripVibe = 'all' | 'nature' | 'coast' | 'explore';
export type IdeaFilters = {
  vibe: TripVibe;
  days: 'all' | '1' | '2' | '3';
  budget: 'all' | '1000000' | '2000000';
  query?: string;
  sort?: 'recommended' | 'budget' | 'days';
};
export type TripIdea = {
  id: string;
  title: string;
  subtitle: string;
  vibe: Exclude<TripVibe, 'all'>;
  days: number;
  budget: number;
  image: string;
  alt: string;
  tag: string;
  activities: string[];
};

export const vibeLabels: Record<TripVibe, string> = {
  all: 'Tất cả trải nghiệm',
  nature: 'Chạm vào thiên nhiên',
  coast: 'Theo tiếng sóng',
  explore: 'Đi và khám phá',
};
export const defaultIdeaFilters: IdeaFilters = { vibe: 'all', days: 'all', budget: 'all' };

// Mẫu lên kế hoạch: mức tiền là gợi ý tự dự trù, không phải giá tour hoặc báo giá dịch vụ.
export const tripIdeas: TripIdea[] = [
  {
    id: 'coast-weekend',
    title: 'Mang mùa hè đi cùng',
    subtitle: 'Một chút nắng, một chút biển, thật nhiều chuyện để kể.',
    vibe: 'coast',
    days: 2,
    budget: 1500000,
    image: '/images/escape-coast.jpg',
    alt: 'Bãi cát sáng và làn nước xanh dưới những hàng dừa',
    tag: 'Vitamin sea',
    activities: ['Dạo biển lúc bình minh', 'Ăn tối cùng hội bạn', 'Một buổi chiều không vội'],
  },
  {
    id: 'forest-reset',
    title: 'Tắt deadline, bật thiên nhiên',
    subtitle: 'Đổi tiếng thông báo lấy tiếng gió qua những tán cây.',
    vibe: 'nature',
    days: 2,
    budget: 1000000,
    image: '/images/escape-forest.jpg',
    alt: 'Rừng cây, đồng cỏ và núi đá trong nắng chiều',
    tag: 'Nạp lại năng lượng',
    activities: ['Đi bộ giữa thiên nhiên', 'Picnic với món mỗi người mang', 'Chụp một tấm ảnh cả nhóm'],
  },
  {
    id: 'discovery-day',
    title: 'Đi đâu cũng được, cùng nhau là được',
    subtitle: 'Một ngày đổi góc nhìn, gom thêm những điều mới mẻ.',
    vibe: 'explore',
    days: 1,
    budget: 700000,
    image: '/images/escape-town.jpg',
    alt: 'Du khách đi trên Cầu Vàng giữa núi rừng',
    tag: 'Một ngày đổi gió',
    activities: ['Chọn một nơi chưa từng đến', 'Thử món ăn mới', 'Dành thời gian ngắm cảnh'],
  },
  {
    id: 'bay-slow',
    title: 'Chậm lại giữa một trời xanh',
    subtitle: 'Cất bớt kế hoạch dày đặc. Để cảnh đẹp dẫn đường.',
    vibe: 'coast',
    days: 3,
    budget: 2000000,
    image: '/images/escape-bay.jpg',
    alt: 'Những hòn đảo đá xanh giữa mặt vịnh yên bình',
    tag: 'Slow travel',
    activities: ['Ngắm mặt nước buổi sớm', 'Khám phá cảnh quan quanh vịnh', 'Một bữa tối kể chuyện cũ'],
  },
  {
    id: 'nature-day',
    title: 'Một ngày đi trốn',
    subtitle: 'Không cần đi thật xa để có một ngày thật khác.',
    vibe: 'nature',
    days: 1,
    budget: 500000,
    image: '/images/escape-forest.jpg',
    alt: 'Đồng cỏ xanh dưới chân núi và rừng cây',
    tag: 'Nhẹ ví, vui đầy',
    activities: ['Mang theo đồ ăn tự chuẩn bị', 'Đi bộ và hít thở', 'Về nhà với một chiếc máy ảnh đầy'],
  },
  {
    id: 'discovery-long',
    title: 'Hội mình còn nhiều nơi để đến',
    subtitle: 'Ba ngày dành riêng cho những người bạn thương.',
    vibe: 'explore',
    days: 3,
    budget: 2500000,
    image: '/images/escape-town.jpg',
    alt: 'Cây cầu trên cao và phong cảnh núi xa',
    tag: 'Thêm một kỷ niệm',
    activities: [
      'Mỗi người chọn một hoạt động',
      'Chừa một buổi để tùy hứng',
      'Tạo album ảnh chung sau chuyến đi',
    ],
  },
];

export const findTripIdea = (id: unknown): TripIdea | undefined =>
  typeof id === 'string' ? tripIdeas.find((idea) => idea.id === id) : undefined;
export const ideaTripUrl = (id: string) => '/trips?idea=' + encodeURIComponent(id) + '#create-trip';
export const MAX_COMPARED_IDEAS = 3;

export function toggleComparedIdea(current: readonly string[], id: string): string[] {
  const valid = [...new Set(current.filter((item) => !!findTripIdea(item)))].slice(0, MAX_COMPARED_IDEAS);
  if (valid.includes(id)) return valid.filter((item) => item !== id);
  if (!findTripIdea(id) || valid.length >= MAX_COMPARED_IDEAS) return valid;
  return [...valid, id];
}

export function filterTripIdeas(filters: IdeaFilters): TripIdea[] {
  const normalize = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  const query = normalize(filters.query ?? '');
  const results = tripIdeas.filter(
    (idea) =>
      (filters.vibe === 'all' || idea.vibe === filters.vibe) &&
      (filters.days === 'all' || idea.days === Number(filters.days)) &&
      (filters.budget === 'all' || idea.budget <= Number(filters.budget)) &&
      normalize(
        [idea.title, idea.subtitle, idea.tag, idea.alt, vibeLabels[idea.vibe], ...idea.activities].join(' '),
      ).includes(query),
  );
  if (filters.sort === 'budget') results.sort((a, b) => a.budget - b.budget);
  if (filters.sort === 'days') results.sort((a, b) => a.days - b.days || a.budget - b.budget);
  return results;
}

export function parseSavedIdeas(raw: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter((id): id is string => typeof id === 'string' && !!findTripIdea(id)))]
      : [];
  } catch {
    return [];
  }
}
