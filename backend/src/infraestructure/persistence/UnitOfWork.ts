import { Sequelize, Transaction } from 'sequelize';
import IUnitOfWork from '../../domain/repositories/IUnitOfWork';

class UnitOfWork implements IUnitOfWork {
  constructor(private db: Sequelize, private afterCommit: () => void) { }

  async run<T>(work: () => Promise<T>): Promise<T> {
    // READ COMMITTED: depois de esperar uma trava, a consulta seguinte já vê o que o outro gravou.
    const isolationLevel = Transaction.ISOLATION_LEVELS.READ_COMMITTED;
    const result = await this.db.transaction({ isolationLevel }, () => work());
    this.afterCommit();
    return result;
  }
}

export default UnitOfWork;
