/** Tudo o que acontece dentro de `run` é gravado junto ou não é gravado. */
interface IUnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}

export default IUnitOfWork;
