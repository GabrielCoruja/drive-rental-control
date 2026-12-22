type Listener = () => void;

/** Avisa quem está ouvindo que algo mudou: o envio de mensagens e as telas abertas. */
class ChangeNotifier {
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  notify(): void {
    this.listeners.forEach((listener) => listener());
  }
}

export default ChangeNotifier;
