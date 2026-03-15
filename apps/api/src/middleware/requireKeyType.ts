import { Request, Response, NextFunction } from 'express';

export function requireKeyType(type: 'publishable' | 'secret') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.keyType !== type && req.keyType !== 'secret') {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: `This endpoint requires a ${type} API key`,
        },
      });
      return;
    }
    next();
  };
}
