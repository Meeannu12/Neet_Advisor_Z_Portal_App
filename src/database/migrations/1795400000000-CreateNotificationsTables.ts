import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateNotificationsTables1795400000000 implements MigrationInterface {
    name = 'CreateNotificationsTables1795400000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. notifications
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "notifications" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "source" character varying(20) NOT NULL,
                "externalId" character varying(150),
                "type" character varying(40) NOT NULL,
                "title" character varying(200) NOT NULL,
                "message" text NOT NULL,
                "targetUserId" uuid,
                "courseId" uuid,
                "targetState" character varying(100),
                "actorDeviceId" character varying(150),
                "metadata" jsonb,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_notifications_externalId" UNIQUE ("externalId"),
                CONSTRAINT "PK_notifications_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_source" ON "notifications" ("source")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_type" ON "notifications" ("type")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_targetUserId" ON "notifications" ("targetUserId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_courseId" ON "notifications" ("courseId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_targetState" ON "notifications" ("targetState")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_createdAt" ON "notifications" ("createdAt")`);

        await queryRunner.query(`
            ALTER TABLE "notifications"
            ADD CONSTRAINT "FK_notifications_targetUserId"
            FOREIGN KEY ("targetUserId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "notifications"
            ADD CONSTRAINT "FK_notifications_courseId"
            FOREIGN KEY ("courseId") REFERENCES "courses"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION
        `);

        // 2. user_notification_reads
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "user_notification_reads" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "notificationId" uuid NOT NULL,
                "readAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_user_notification_reads_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_notification_reads_user_notif"
            ON "user_notification_reads" ("userId", "notificationId")
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_user_notification_reads_userId" ON "user_notification_reads" ("userId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_user_notification_reads_notificationId" ON "user_notification_reads" ("notificationId")`);

        await queryRunner.query(`
            ALTER TABLE "user_notification_reads"
            ADD CONSTRAINT "FK_user_notification_reads_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "user_notification_reads"
            ADD CONSTRAINT "FK_user_notification_reads_notificationId"
            FOREIGN KEY ("notificationId") REFERENCES "notifications"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "user_notification_reads"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "notifications"`);
    }
}
