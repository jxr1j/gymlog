import { useNavigate } from 'react-router';
import { Segmented } from '../../components/Segmented';

type Area = 'training' | 'body';

/** Top switch of the progress tab: training analysis or body weight. */
export function ProgressSwitch({ value }: { value: Area }) {
  const navigate = useNavigate();
  return (
    <Segmented<Area>
      label="Bereich"
      options={[
        { id: 'training', label: 'Training' },
        { id: 'body', label: 'Körper' },
      ]}
      value={value}
      onChange={(v) => navigate(v === 'body' ? '/progress/body' : '/progress', { replace: true })}
    />
  );
}
