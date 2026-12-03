import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSavedVideosTable1795300000000 implements MigrationInterface {
    name = 'CreateSavedVideosTable1795300000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "saved_videos" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "videoId" uuid NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_saved_videos_id" PRIMARY KEY ("id")
            )
        `);

        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_saved_videos_user_video"
            ON "saved_videos" ("userId", "videoId")
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_saved_videos_userId" ON "saved_videos" ("userId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_saved_videos_videoId" ON "saved_videos" ("videoId")`);

        await queryRunner.query(`
            ALTER TABLE "saved_videos"
            ADD CONSTRAINT "FK_saved_videos_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "saved_videos"
            ADD CONSTRAINT "FK_saved_videos_videoId"
            FOREIGN KEY ("videoId") REFERENCES "videos"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "saved_videos"`);
    }
}
