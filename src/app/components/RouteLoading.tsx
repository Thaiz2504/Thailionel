import ResourceState from './ResourceState.tsx';

export default function RouteLoading({ title }: { title: string }) {
  return (
    <div className="stack">
      <h1>{title}</h1>
      <ResourceState loading title="Đang mở nội dung" description="" />
    </div>
  );
}
