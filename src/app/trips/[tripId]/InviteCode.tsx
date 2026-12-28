'use client';
import { QRCodeCanvas } from 'qrcode.react';
import { useRef } from 'react';

export default function InviteCode({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  function download() {
    if (!canvas.current) return;
    const link = document.createElement('a');
    link.href = canvas.current.toDataURL('image/png');
    link.download = 'chot-keo-ma-moi.png';
    link.click();
  }
  return (
    <div className="invite-code">
      <QRCodeCanvas
        ref={canvas}
        value={url}
        level="M"
        marginSize={4}
        size={640}
        fgColor="#082e43"
        title="Mã QR tham gia kèo"
      />
      <strong>Quét mã để tham gia kèo</strong>
      {local && (
        <p className="muted">
          Địa chỉ này chỉ mở trên máy hiện tại. Hãy mở web bằng địa chỉ điện thoại truy cập được trước khi
          chia sẻ mã.
        </p>
      )}
      <button type="button" className="secondary" onClick={download}>
        Tải mã QR
      </button>
    </div>
  );
}
