import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useActiveWorkout } from './useActiveWorkout';

/** When the app opens on the start screen with a workout still running, go straight back to it. */
export function ResumeActiveWorkout() {
  const active = useActiveWorkout();
  const location = useLocation();
  const navigate = useNavigate();
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current || active === undefined) return;
    checked.current = true;
    if (active && location.pathname === '/') navigate('/workout');
  }, [active, location.pathname, navigate]);
  return null;
}
