import { MigrationInterface, QueryRunner } from "typeorm";

export class AddResourcesTables1796000000000 implements MigrationInterface {
    name = 'AddResourcesTables1796000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "resource_sets" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "slug" character varying(140) NOT NULL,
                "title" character varying(255) NOT NULL,
                "detailTitle" character varying(255),
                "description" text,
                "sessions" jsonb NOT NULL DEFAULT '[]',
                "courseId" uuid,
                "displayOrder" integer NOT NULL DEFAULT 0,
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_resource_sets" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_resource_sets_slug" UNIQUE ("slug"),
                CONSTRAINT "FK_resource_sets_course" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_resource_sets_course" ON "resource_sets" ("courseId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_resource_sets_order" ON "resource_sets" ("displayOrder")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_resource_sets_active" ON "resource_sets" ("isActive")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "resource_entries" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "resourceSetId" uuid NOT NULL,
                "groupTitle" character varying(255),
                "groupOrder" integer NOT NULL DEFAULT 0,
                "entryOrder" integer NOT NULL DEFAULT 0,
                "date" character varying(60),
                "title" character varying(255),
                "description" text,
                "links" jsonb NOT NULL DEFAULT '[]',
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_resource_entries" PRIMARY KEY ("id"),
                CONSTRAINT "FK_resource_entries_set" FOREIGN KEY ("resourceSetId") REFERENCES "resource_sets"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_resource_entries_set_order" ON "resource_entries" ("resourceSetId", "groupOrder", "entryOrder")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_resource_entries_active" ON "resource_entries" ("isActive")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "resource_entries"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "resource_sets"`);
    }
}
