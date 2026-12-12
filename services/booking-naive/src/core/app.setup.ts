import { randomUUID } from 'node:crypto';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import type { RequestWithId } from '../common/interfaces/request-with-id.js';

interface HttpResponseLike {
    setHeader(name: string, value: string): this;
}

/** Applies shared HTTP middleware and validation pipes for main.ts and HTTP tests. */
export function configureBookingApp(app: INestApplication): void {
    app.use((req: RequestWithId, res: HttpResponseLike, next: () => void) => {
        const headerId = req.headers['x-request-id'];
        const requestId =
            typeof headerId === 'string' && headerId.length > 0 ? headerId : randomUUID();

        req.requestId = requestId;
        res.setHeader('x-request-id', requestId);

        next();
    });

    app.useGlobalPipes(new StandardSchemaValidationPipe({ transform: true }));

    app.enableShutdownHooks();
}
