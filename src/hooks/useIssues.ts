import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../contexts/RealtimeContext';
import type { Issue } from '../types';

export function useIssues() {
  const { revision, status: realtimeStatus } = useRealtime();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  const hasLoaded = useRef(false);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequest = ++request.current;

    if (!supabase) {
      if (mounted.current) {
        setIssues([]);
        setError('');
        setLoading(false);
        hasLoaded.current = true;
      }
      return;
    }

    // Keep the current reports visible during background realtime refreshes.
    if (mounted.current && !hasLoaded.current) setLoading(true);

    try {
      const { data, error: queryError } = await supabase
        .from('public_issues')
        .select('*')
        .order('created_at', { ascending: false });

      if (!mounted.current || currentRequest !== request.current) return;
      if (queryError) throw queryError;

      setIssues((data || []) as Issue[]);
      setError('');
    } catch (queryError) {
      if (mounted.current && currentRequest === request.current) {
        setError(queryError instanceof Error ? queryError.message : 'Unable to load community reports.');
      }
    } finally {
      if (mounted.current && currentRequest === request.current) {
        hasLoaded.current = true;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current += 1;
    };
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, revision, realtimeStatus]);

  return { issues, loading, error, refresh };
}
