import { MigrationInterface, QueryRunner } from "typeorm";

export class EnhanceChoiceListsAndPreferences1795500000000 implements MigrationInterface {
    name = 'EnhanceChoiceListsAndPreferences1795500000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Allow empty Custom choice list drafts without rank/category/domicileState
        await queryRunner.query(`ALTER TABLE "choice_lists" ALTER COLUMN "neetRank" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ALTER COLUMN "candidateCategory" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ALTER COLUMN "domicileState" DROP NOT NULL`);

        await queryRunner.query(`ALTER TABLE "choice_lists" ADD COLUMN IF NOT EXISTS "rankType" character varying(20) NOT NULL DEFAULT 'AIR'`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ADD COLUMN IF NOT EXISTS "selectedCourses" jsonb`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ADD COLUMN IF NOT EXISTS "selectedInstituteTypes" jsonb`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ADD COLUMN IF NOT EXISTS "selectedInstituteStates" jsonb`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ADD COLUMN IF NOT EXISTS "selectedQuotas" jsonb`);

        // 2. Store user's manual chance override separately from computed chanceTag
        await queryRunner.query(`ALTER TABLE "choice_list_items" ADD COLUMN IF NOT EXISTS "userChanceTag" character varying(20)`);

        // 3. User counselling preferences for AI generation (6 sections)
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "user_counselling_preferences" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "counsellingTypeId" uuid NOT NULL,
                "session" character varying(50),
                "rankValue" integer,
                "rankType" character varying(20) NOT NULL DEFAULT 'AIR',
                "courses" jsonb NOT NULL DEFAULT '[]',
                "instituteTypes" jsonb NOT NULL DEFAULT '[]',
                "instituteStates" jsonb NOT NULL DEFAULT '[]',
                "quotas" jsonb NOT NULL DEFAULT '[]',
                "candidateCategory" character varying(20),
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_user_counselling_preferences_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_counselling_preferences_user_ct"
            ON "user_counselling_preferences" ("userId", "counsellingTypeId")
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_user_counselling_preferences_userId" ON "user_counselling_preferences" ("userId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_user_counselling_preferences_counsellingTypeId" ON "user_counselling_preferences" ("counsellingTypeId")`);

        await queryRunner.query(`
            ALTER TABLE "user_counselling_preferences"
            ADD CONSTRAINT "FK_user_counselling_preferences_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "user_counselling_preferences"
            ADD CONSTRAINT "FK_user_counselling_preferences_counsellingTypeId"
            FOREIGN KEY ("counsellingTypeId") REFERENCES "counselling_types"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);

        // 4. Error reports submitted from choice item details
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "choice_item_error_reports" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "choiceListId" uuid,
                "choiceListItemId" uuid,
                "collegeSeatId" uuid NOT NULL,
                "category" character varying(100),
                "message" text NOT NULL,
                "status" character varying(20) NOT NULL DEFAULT 'pending',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_choice_item_error_reports_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_choice_item_error_reports_userId" ON "choice_item_error_reports" ("userId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_choice_item_error_reports_choiceListId" ON "choice_item_error_reports" ("choiceListId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_choice_item_error_reports_collegeSeatId" ON "choice_item_error_reports" ("collegeSeatId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_choice_item_error_reports_status" ON "choice_item_error_reports" ("status")`);

        await queryRunner.query(`
            ALTER TABLE "choice_item_error_reports"
            ADD CONSTRAINT "FK_choice_item_error_reports_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "choice_item_error_reports"
            ADD CONSTRAINT "FK_choice_item_error_reports_choiceListId"
            FOREIGN KEY ("choiceListId") REFERENCES "choice_lists"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "choice_item_error_reports"
            ADD CONSTRAINT "FK_choice_item_error_reports_collegeSeatId"
            FOREIGN KEY ("collegeSeatId") REFERENCES "college_seats"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);

        // 5. Saved folder filter presets per user & choice list
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "choice_list_filter_presets" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "choiceListId" uuid NOT NULL,
                "filters" jsonb NOT NULL DEFAULT '{}',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_choice_list_filter_presets_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_choice_list_filter_presets_user_list"
            ON "choice_list_filter_presets" ("userId", "choiceListId")
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_choice_list_filter_presets_userId" ON "choice_list_filter_presets" ("userId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_choice_list_filter_presets_choiceListId" ON "choice_list_filter_presets" ("choiceListId")`);

        await queryRunner.query(`
            ALTER TABLE "choice_list_filter_presets"
            ADD CONSTRAINT "FK_choice_list_filter_presets_userId"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "choice_list_filter_presets"
            ADD CONSTRAINT "FK_choice_list_filter_presets_choiceListId"
            FOREIGN KEY ("choiceListId") REFERENCES "choice_lists"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "choice_list_filter_presets"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "choice_item_error_reports"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "user_counselling_preferences"`);
        await queryRunner.query(`ALTER TABLE "choice_list_items" DROP COLUMN IF EXISTS "userChanceTag"`);
        await queryRunner.query(`ALTER TABLE "choice_lists" DROP COLUMN IF EXISTS "selectedQuotas"`);
        await queryRunner.query(`ALTER TABLE "choice_lists" DROP COLUMN IF EXISTS "selectedInstituteStates"`);
        await queryRunner.query(`ALTER TABLE "choice_lists" DROP COLUMN IF EXISTS "selectedInstituteTypes"`);
        await queryRunner.query(`ALTER TABLE "choice_lists" DROP COLUMN IF EXISTS "selectedCourses"`);
        await queryRunner.query(`ALTER TABLE "choice_lists" DROP COLUMN IF EXISTS "rankType"`);
        await queryRunner.query(`UPDATE "choice_lists" SET "domicileState" = '' WHERE "domicileState" IS NULL`);
        await queryRunner.query(`UPDATE "choice_lists" SET "candidateCategory" = 'GEN' WHERE "candidateCategory" IS NULL`);
        await queryRunner.query(`UPDATE "choice_lists" SET "neetRank" = 1 WHERE "neetRank" IS NULL`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ALTER COLUMN "domicileState" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ALTER COLUMN "candidateCategory" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "choice_lists" ALTER COLUMN "neetRank" SET NOT NULL`);
    }
}
