'use client';

import { useEffect, useRef, useState } from 'react';
import { parseFormDraft, type FormDraft } from '../../lib/form-draft.ts';

export function useFormDraft(
  key: string,
  fields: readonly string[],
  extra: Record<string, unknown>,
  restoreExtra: (draft: FormDraft) => boolean,
) {
  const ref = useRef<HTMLFormElement>(null);
  const latest = useRef({ fields, extra, restoreExtra });
  latest.current = { fields, extra, restoreExtra };
  const [saved, setSaved] = useState<FormDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');
  const [restoring, setRestoring] = useState<FormDraft | null>(null);
  const applying = useRef(false);
  const extraJson = JSON.stringify(extra);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      const value = parseFormDraft(raw, latest.current.fields);
      if (raw && !value) sessionStorage.removeItem(key);
      setSaved(value);
    } catch {
      setMessage('Trình duyệt không cho lưu nháp. Hãy giữ trang này mở đến khi gửi xong.');
    }
  }, [key]);

  function save() {
    if (!ref.current || applying.current) return;
    const values: Record<string, string> = {};
    for (const field of latest.current.fields) {
      const element = ref.current.elements.namedItem(field);
      if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement)
        values[field] = element.value;
    }
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ version: 1, savedAt: Date.now(), fields: values, extra: latest.current.extra }),
      );
      setMessage('Đã lưu nháp trong phiên này. Có thể khôi phục trong 24 giờ.');
    } catch {
      setMessage('Không lưu được bản nháp. Hãy giữ trang này mở đến khi gửi xong.');
    }
  }

  function changed() {
    if (!applying.current) {
      setDirty(true);
      save();
    }
  }
  useEffect(() => {
    if (dirty) save();
  }, [extraJson, dirty]); // extra chứa các lựa chọn không có trong trường nhập.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!restoring || !ref.current) return;
    for (const [name, value] of Object.entries(restoring.fields)) {
      const element = ref.current.elements.namedItem(name);
      if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement) {
        const prototype =
          element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    applying.current = false;
    setRestoring(null);
    setSaved(null);
    setDirty(true);
    ref.current.dataset.unsaved = 'true';
    setMessage('Đã khôi phục bản nháp. Kiểm tra lại trước khi gửi.');
  }, [restoring]);

  function restore() {
    if (!saved) return;
    if (!latest.current.restoreExtra(saved)) {
      setMessage('Bản nháp không còn phù hợp với dữ liệu hiện tại. Hãy bỏ bản lưu và nhập lại.');
      return;
    }
    applying.current = true;
    setRestoring(saved);
  }
  function discard() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Không lưu được thì cũng không có bản nháp để xóa. */
    }
    setSaved(null);
    setMessage('Đã bỏ bản lưu; nội dung đang nhập vẫn được giữ trên trang.');
  }
  function clear() {
    discard();
    setDirty(false);
    if (ref.current) delete ref.current.dataset.unsaved;
  }
  return { ref, changed, restore, discard, clear, saved: Boolean(saved), message };
}

export function DraftNotice({
  draft,
  disabled,
}: {
  draft: ReturnType<typeof useFormDraft>;
  disabled: boolean;
}) {
  return (
    <div className="draft-notice">
      {draft.saved && (
        <div className="notice">
          <p>Có bản nháp chưa gửi trong phiên trình duyệt này.</p>
          <div className="actions">
            <button type="button" className="secondary" disabled={disabled} onClick={draft.restore}>
              Khôi phục bản nháp
            </button>
            <button type="button" className="secondary" disabled={disabled} onClick={draft.discard}>
              Bỏ bản lưu
            </button>
          </div>
        </div>
      )}
      {draft.message && (
        <p className="small muted" role="status">
          {draft.message}
        </p>
      )}
    </div>
  );
}
