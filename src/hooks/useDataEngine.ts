import { useEffect, useRef } from 'react';
import { DataEngineClient } from '@/workers/workerClient';

/**
 * Manages a single DataEngineClient instance per component lifecycle
 * and guarantees worker termination on unmount to prevent memory leaks.
 */
export function useDataEngine(): DataEngineClient {
  const clientRef = useRef<DataEngineClient | null>(null);

  if (!clientRef.current) {
    clientRef.current = new DataEngineClient();
  }

  useEffect(() => {
    const client = clientRef.current;
    return () => {
      client?.dispose();
    };
  }, []);

  return clientRef.current;
}
