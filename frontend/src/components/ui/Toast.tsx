import Icon from './Icon';

export default function Toast({ text }: { text: string }) {
  return <div role="status" className="toast"><Icon name="shield" size={18} />{text}</div>;
}
