'use client';

import { useEffect, useRef, useState } from 'react';

export function useClipboard<T extends HTMLInputElement | HTMLTextAreaElement = HTMLInputElement>(
  text: string,
  successMessage: string,
) {
  const field = useRef<T>(null);
  const request = useRef(0);
  const copying = useRef(false);
  const [state, setState] = useState({ pending: false, manual: false, message: '' });

  useEffect(() => {
    request.current++;
    copying.current = false;
    setState({ pending: false, manual: false, message: '' });
    return () => {
      request.current++;
    };
  }, [text]);

  useEffect(() => {
    if (!state.manual) return;
    field.current?.focus();
    field.current?.select();
  }, [state.manual]);

  async function copy() {
    if (copying.current) return;
    copying.current = true;
    const current = ++request.current;
    setState({ pending: true, manual: false, message: '' });
    try {
      await navigator.clipboard.writeText(text);
      if (request.current === current) setState({ pending: false, manual: false, message: successMessage });
    } catch {
      if (request.current === current)
        setState({
          pending: false,
          manual: true,
          message: 'Trình duyệt chưa cho phép sao chép. Bạn có thể sao chép nội dung đã chọn trong ô.',
        });
    } finally {
      if (request.current === current) copying.current = false;
    }
  }

  return { ...state, field, copy };
}
