import pg from 'pg';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';

export interface StartedPostgres {
    container: StartedTestContainer;
    connectionUri: string;
}

export class DockerTestHelper {
    private constructor() {}

    /**
     * Starts a Postgres Testcontainer and waits until SELECT 1 succeeds.
     * Returns null when Docker is unavailable and DOCKER_REQUIRED !== '1';
     * throws loudly when DOCKER_REQUIRED === '1'.
     */
    static async tryStartPostgresContainer(): Promise<StartedPostgres | null> {
        const image = process.env.TEST_POSTGRES_IMAGE ?? 'postgres:17-alpine';
        let container: StartedTestContainer;

        try {
            container = await new GenericContainer(image)
                .withEnvironment({
                    POSTGRES_USER: 'postgres',
                    POSTGRES_PASSWORD: 'postgres',
                    POSTGRES_DB: 'booking',
                })
                .withExposedPorts(5432)
                .withWaitStrategy(Wait.forListeningPorts())
                .start();
        } catch (error) {
            if (process.env.DOCKER_REQUIRED === '1') {
                throw new Error(
                    `DOCKER_REQUIRED=1 but Docker is unavailable: ${
                        error instanceof Error ? error.message : String(error)
                    }`,
                    { cause: error },
                );
            }
            console.warn(
                'SKIPPED: Docker unavailable; run with DOCKER_REQUIRED=1 for mandatory Phase 1 verification.',
            );
            return null;
        }

        const host = container.getHost();
        const port = container.getMappedPort(5432);
        const connectionUri = `postgresql://postgres:postgres@${host}:${port}/booking`;

        const deadline = Date.now() + 25_000;
        if (await DockerTestHelper.waitForPostgres(connectionUri, deadline)) {
            return { container, connectionUri };
        }

        await container.stop();
        throw new Error('Postgres Testcontainer did not become ready in time');
    }

    private static async waitForPostgres(
        connectionUri: string,
        deadline: number,
    ): Promise<boolean> {
        if (Date.now() >= deadline) {
            return false;
        }

        const pool = new pg.Pool({ connectionString: connectionUri, max: 1 });
        try {
            await pool.query('SELECT 1');
            await pool.end();

            return true;
        } catch {
            await pool.end().catch(() => {});
            await new Promise((resolve) => setTimeout(resolve, 200));

            return DockerTestHelper.waitForPostgres(connectionUri, deadline);
        }
    }
}
