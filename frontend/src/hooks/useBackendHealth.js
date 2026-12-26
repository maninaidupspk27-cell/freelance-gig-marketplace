import { useEffect, useState } from 'react';
import { healthApi } from '../services/endpoints';

export function useBackendHealth() {
  const [status, setStatus] = useState('checking'); // checking | online | offline
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const res = await healthApi.check();
        if (active) {
          setStatus('online');
          setInfo(res.data);
        }
      } catch {
        if (active) {
          setStatus('offline');
          setInfo(null);
        }
      }
    };
    check();
    return () => {
      active = false;
    };
  }, []);

  return { status, info };
}
