interface ICustomError extends Error {
  /** Erros da aplicação */
  statusCode?: number;
  /** Erros do próprio Express, como um JSON mal escrito */
  status?: number;
}

export default ICustomError;
