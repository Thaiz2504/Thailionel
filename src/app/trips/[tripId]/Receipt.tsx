'use client';
import Image from 'next/image';
import { useState } from 'react';
import { get, put } from '../../../lib/api';
import { errorMessage } from '../../components/client';

async function compress(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error();
  const photo = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    for (const side of [1600, 1280, 960, 720]) {
      const k = Math.min(1, side / Math.max(photo.width, photo.height));
      canvas.width = Math.max(1, Math.round(photo.width * k));
      canvas.height = Math.max(1, Math.round(photo.height * k));
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.84).split(',')[1];
      if (image && image.length <= 699048) return image;
    }
    throw new Error();
  } finally {
    photo.close();
  }
}
export default function Receipt({
  url,
  version,
  attached,
  editable,
  run,
  busy,
}: {
  url: string;
  version: number;
  attached: boolean;
  editable: boolean;
  busy: boolean;
  run: (work: () => Promise<string>) => Promise<boolean>;
}) {
  const [photo, setPhoto] = useState('');
  const [draft, setDraft] = useState('');
  const [removing, setRemoving] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  if (!attached && !editable) return null;
  async function view() {
    if (photo) {
      setPhoto('');
      return;
    }
    setPending(true);
    setError('');
    try {
      setPhoto((await get<{ image: string }>(url)).image);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  function save(image: string | null) {
    void run(async () => {
      await put(url, { version, image });
      return image ? 'Đã lưu hóa đơn.' : 'Đã xóa hóa đơn.';
    }).then((ok) => {
      if (ok) {
        setPhoto('');
        setDraft('');
        setRemoving(false);
      }
    });
  }
  return (
    <details className="receipt" data-unsaved={!!draft || pending || removing}>
      <summary>{attached ? 'Hóa đơn đính kèm' : 'Đính kèm hóa đơn'}</summary>
      {attached && !draft && (
        <button className="secondary view-receipt" disabled={busy || pending} onClick={view}>
          {photo ? 'Ẩn ảnh' : 'Xem hóa đơn'}
        </button>
      )}
      {(draft || photo) && (
        <Image
          unoptimized
          width={600}
          height={800}
          alt={draft ? 'Xem trước hóa đơn' : 'Ảnh hóa đơn'}
          src={'data:image/jpeg;base64,' + (draft || photo)}
        />
      )}
      {editable && !removing && (
        <>
          <p className="small muted">
            Cả nhóm xem được ảnh. Hãy che dữ liệu riêng trước khi tải lên. JPG, PNG hoặc WebP, tối đa 12 MB.
          </p>
          <input
            type="file"
            aria-label="Chọn ảnh hóa đơn"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || pending}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = '';
              setPending(true);
              setDraft('');
              setError('');
              try {
                setDraft(await compress(file));
              } catch {
                setError('Không đọc được ảnh. Kiểm tra định dạng và dung lượng.');
              } finally {
                setPending(false);
              }
            }}
          />
          {draft ? (
            <div>
              <button className="save-receipt" disabled={busy} onClick={() => save(draft)}>
                {attached ? 'Thay hóa đơn' : 'Lưu hóa đơn'}
              </button>
              <button className="secondary" disabled={busy} onClick={() => setDraft('')}>
                Bỏ ảnh
              </button>
            </div>
          ) : (
            attached && (
              <button className="secondary" disabled={pending || busy} onClick={() => setRemoving(true)}>
                Xóa ảnh
              </button>
            )
          )}
        </>
      )}
      {removing && (
        <div>
          <p>Xóa ảnh hóa đơn của nhóm?</p>
          <button disabled={busy} onClick={() => save(null)}>
            Xóa hóa đơn
          </button>
          <button disabled={busy} className="secondary" onClick={() => setRemoving(false)}>
            Giữ lại
          </button>
        </div>
      )}
      {pending && <p role="status">Đang xử lý ảnh…</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
