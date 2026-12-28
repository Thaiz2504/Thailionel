'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ideaTripUrl, vibeLabels, type TripIdea } from '../../lib/trip-ideas.ts';
import { formatMoney } from '../../lib/trip-ui.ts';
import TravelIcon from './TravelIcon.tsx';
import ComparisonViewport from './ComparisonViewport.tsx';

export default function IdeaComparison({
  ideas,
  groupSize,
  onRemove,
  onClear,
}: {
  ideas: TripIdea[];
  groupSize: number;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  if (!ideas.length) return null;
  return (
    <section
      className="idea-comparison"
      id="idea-comparison"
      tabIndex={-1}
      aria-labelledby="comparison-title"
    >
      <div className="comparison-heading">
        <div>
          <h3 id="comparison-title">So sánh ý tưởng của hội mình</h3>
        </div>
        <button type="button" className="secondary" onClick={onClear}>
          Bỏ tất cả
        </button>
      </div>
      <p className="muted small">
        {ideas.length === 1 ? 'Chọn thêm một ý tưởng để đối chiếu. ' : ''}Các ý tưởng đã chọn được giữ khi đổi
        bộ lọc, trong lần mở trang này.
      </p>
      <ComparisonViewport revision={ideas.map((idea) => idea.id).join('|')}>
        <table className="comparison-table" style={{ '--comparison-count': ideas.length } as CSSProperties}>
          <caption className="sr-only">
            So sánh thời gian, ngân sách và hoạt động cho nhóm {groupSize} người
          </caption>
          <thead>
            <tr>
              <th scope="col">Chuyến đi</th>
              {ideas.map((idea) => (
                <th scope="col" key={idea.id}>
                  <div className="comparison-photo">
                    <Image src={idea.image} alt={idea.alt} fill sizes="240px" />
                  </div>
                  <span>{idea.title}</span>
                  <button
                    type="button"
                    className="text-button"
                    aria-label={'Bỏ chọn: ' + idea.title}
                    onClick={() => onRemove(idea.id)}
                  >
                    <TravelIcon name="close" size={16} /> Bỏ chọn
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Trải nghiệm</th>
              {ideas.map((idea) => (
                <td key={idea.id}>{vibeLabels[idea.vibe]}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">Thời gian</th>
              {ideas.map((idea) => (
                <td key={idea.id}>
                  {idea.days} ngày{idea.days > 1 ? ' · ' + (idea.days - 1) + ' đêm' : ''}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Dự trù / người</th>
              {ideas.map((idea) => (
                <td className="comparison-money" key={idea.id}>
                  {formatMoney(idea.budget)}
                </td>
              ))}
            </tr>
            <tr className="comparison-group">
              <th scope="row">Hội {groupSize} người</th>
              {ideas.map((idea) => (
                <td className="comparison-money" key={idea.id}>
                  {formatMoney(idea.budget * groupSize)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Gợi ý hoạt động</th>
              {ideas.map((idea) => (
                <td key={idea.id}>
                  <ul>
                    {idea.activities.map((activity) => (
                      <li key={activity}>{activity}</li>
                    ))}
                  </ul>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Bắt đầu kế hoạch</th>
              {ideas.map((idea) => (
                <td key={idea.id}>
                  <Link className="button" href={ideaTripUrl(idea.id)} aria-label={'Lên kèo: ' + idea.title}>
                    Lên kèo <TravelIcon name="arrow" size={16} />
                  </Link>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </ComparisonViewport>
      <p className="small muted">
        Dự trù nhóm = số người × mức gợi ý mỗi người, không phải báo giá dịch vụ. Chọn số người ở bộ lọc để
        cập nhật bảng.
      </p>
    </section>
  );
}
