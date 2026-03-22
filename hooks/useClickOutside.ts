hooks/useClickOutside.ts
import { useEffect, useRef, RefObject } from 'react';

/**
 * Custom React hook that fires a callback when a click occurs outside the referenced element.
 *
 * @param callback - Function to call when an outside click is detected
 * @returns ref - React ref to attach to the element you want to monitor
 *
 * @example
 * const ref = useClickOutside<HTMLDivElement>(() => setIsOpen(false));
 * return <div ref={ref}>...</div>;
 */
function useClickOutside<T extends HTMLElement = HTMLElement>(
  callback: (event: MouseEvent | TouchEvent) => void
): RefObject<T> {
  const ref = useRef<T>(null);
  const callbackRef = useRef(callback);

  // Keep callback ref up to date without re-running the effect
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    const handleEvent = (event: MouseEvent | TouchEvent) => {
      const element = ref.current;

      if (!element) {
        return;
      }

      // Check if the click target is outside the referenced element
      const target = event.target as Node;

      if (!element.contains(target)) {
        callbackRef.current(event);
      }
    };

    // Use mousedown/touchstart to fire before click events so that
    // interactive elements inside portals (e.g. modals) can stop propagation
    document.addEventListener('mousedown', handleEvent, true);
    document.addEventListener('touchstart', handleEvent, true);

    return () => {
      document.removeEventListener('mousedown', handleEvent, true);
      document.removeEventListener('touchstart', handleEvent, true);
    };
  }, []); // empty dep array — we use callbackRef to avoid re-subscribing on every render

  return ref;
}

export default useClickOutside;