import { MigrationInterface, QueryRunner } from "typeorm";

export class AddExploreModulesAndMetadata1795800000000 implements MigrationInterface {
    name = 'AddExploreModulesAndMetadata1795800000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Universities table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "universities" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying(255) NOT NULL,
                "slug" character varying(255) NOT NULL,
                "universityType" character varying(60),
                "state" character varying(100),
                "websiteUrl" character varying(500),
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_universities" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_universities_name" UNIQUE ("name"),
                CONSTRAINT "UQ_universities_slug" UNIQUE ("slug")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_universities_type" ON "universities" ("universityType")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_universities_state" ON "universities" ("state")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_universities_active" ON "universities" ("isActive")`);

        // 2. Extend colleges
        await queryRunner.query(`ALTER TABLE "colleges" ADD COLUMN IF NOT EXISTS "managementType" character varying(60)`);
        await queryRunner.query(`ALTER TABLE "colleges" ADD COLUMN IF NOT EXISTS "localDistinction" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "colleges" ADD COLUMN IF NOT EXISTS "universityId" uuid`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_colleges_management_type" ON "colleges" ("managementType")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_colleges_university_id" ON "colleges" ("universityId")`);
        await queryRunner.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'FK_colleges_university'
                ) THEN
                    ALTER TABLE "colleges"
                    ADD CONSTRAINT "FK_colleges_university"
                    FOREIGN KEY ("universityId") REFERENCES "universities"("id") ON DELETE SET NULL;
                END IF;
            END $$
        `);

        // Backfill universities from existing colleges.universityName
        await queryRunner.query(`
            INSERT INTO "universities" ("name", "slug", "state", "isActive")
            SELECT DISTINCT
                TRIM("universityName") AS name,
                TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(TRIM("universityName")), '[^a-z0-9]+', '-', 'g')) AS slug,
                MAX("state") AS state,
                true
            FROM "colleges"
            WHERE "universityName" IS NOT NULL AND TRIM("universityName") <> ''
            GROUP BY TRIM("universityName")
            ON CONFLICT ("name") DO NOTHING
        `);
        await queryRunner.query(`
            UPDATE "colleges" c
            SET "universityId" = u."id"
            FROM "universities" u
            WHERE c."universityId" IS NULL
              AND c."universityName" IS NOT NULL
              AND LOWER(TRIM(c."universityName")) = LOWER(TRIM(u."name"))
        `);

        // 3. Extend college_seats
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "hostelFeeMin" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "hostelFeeMax" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "hostelFeePeriod" character varying(20)`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "degreeTerm" character varying(40)`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "durationYears" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "feeUpdatedFor" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "bondUpdatedFor" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "stipendUpdatedFor" integer`);

        // 4. Medical courses directory table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "medical_courses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying(200) NOT NULL,
                "slug" character varying(200) NOT NULL,
                "courseTrack" character varying(20),
                "clinicalType" character varying(40) NOT NULL,
                "degreeType" character varying(40) NOT NULL,
                "degreeTerm" character varying(40) NOT NULL,
                "durationYears" integer,
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_medical_courses" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_medical_courses_name" UNIQUE ("name"),
                CONSTRAINT "UQ_medical_courses_slug" UNIQUE ("slug")
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_medical_courses_track" ON "medical_courses" ("courseTrack")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_medical_courses_clinical" ON "medical_courses" ("clinicalType")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_medical_courses_degree_type" ON "medical_courses" ("degreeType")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_medical_courses_degree_term" ON "medical_courses" ("degreeTerm")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_medical_courses_active" ON "medical_courses" ("isActive")`);

        await queryRunner.query(`
            INSERT INTO "medical_courses" ("name", "slug", "courseTrack", "clinicalType", "degreeType", "degreeTerm", "durationYears", "isActive")
            VALUES
                ('Diploma in Anaesthesia', 'diploma-in-anaesthesia', 'PG', 'PARA_CLINICAL', 'DIPLOMA', 'DIPLOMA', 2, true),
                ('Doctor of Medicine in General Medicine', 'md-general-medicine', 'PG', 'CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MD Anaesthesiology', 'md-anaesthesiology', 'PG', 'CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MD Hospital Administration', 'md-hospital-administration', 'PG', 'NON_CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MD Paediatrics', 'md-paediatrics', 'PG', 'CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MD Radio-Diagnosis', 'md-radio-diagnosis', 'PG', 'CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MD Anatomy', 'md-anatomy', 'PG', 'PRE_CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MD Pathology', 'md-pathology', 'PG', 'PARA_CLINICAL', 'DEGREE', 'MD', 3, true),
                ('MS General Surgery', 'ms-general-surgery', 'PG', 'CLINICAL', 'DEGREE', 'MS', 3, true),
                ('MS Orthopaedics', 'ms-orthopaedics', 'PG', 'CLINICAL', 'DEGREE', 'MS', 3, true),
                ('DNB General Medicine', 'dnb-general-medicine', 'PG', 'CLINICAL', 'DEGREE', 'DNB', 3, true),
                ('MCh Neuro Surgery (6 Years)', 'mch-neuro-surgery-6-years', 'PG', 'CLINICAL', 'DEGREE_6_YEARS', 'MCH', 6, true),
                ('Master of Public Health (MPH)', 'mph-public-health', 'PG', 'NON_CLINICAL', 'DEGREE', 'MPH', 2, true),
                ('MBBS', 'mbbs', 'UG', 'CLINICAL', 'DEGREE', 'MD', 5, true)
            ON CONFLICT ("name") DO NOTHING
        `);

        // 5. Extend counselling_types + Counselling Events, Announcements & Notification Preferences
        await queryRunner.query(`ALTER TABLE "counselling_types" ADD COLUMN IF NOT EXISTS "counsellingCategory" character varying(60)`);
        await queryRunner.query(`ALTER TABLE "counselling_types" ADD COLUMN IF NOT EXISTS "region" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "counselling_types" ADD COLUMN IF NOT EXISTS "iconUrl" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "counselling_types" ADD COLUMN IF NOT EXISTS "websiteUrl" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "counselling_types" ADD COLUMN IF NOT EXISTS "registrationUrl" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "counselling_types" ADD COLUMN IF NOT EXISTS "prospectusUrl" character varying(500)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_types_category" ON "counselling_types" ("counsellingCategory")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_types_region" ON "counselling_types" ("region")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "counselling_events" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "counsellingTypeId" uuid NOT NULL,
                "title" character varying(255) NOT NULL,
                "description" text,
                "startAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "endAt" TIMESTAMP WITH TIME ZONE,
                "status" character varying(20) NOT NULL DEFAULT 'upcoming',
                "eventType" character varying(60),
                "roundLabel" character varying(60),
                "officialUrl" character varying(500),
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_counselling_events" PRIMARY KEY ("id"),
                CONSTRAINT "FK_counselling_events_ct" FOREIGN KEY ("counsellingTypeId") REFERENCES "counselling_types"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_events_ct" ON "counselling_events" ("counsellingTypeId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_events_start" ON "counselling_events" ("startAt")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_events_status" ON "counselling_events" ("status")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "counselling_announcements" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "counsellingTypeId" uuid NOT NULL,
                "title" character varying(255) NOT NULL,
                "summary" text,
                "category" character varying(80),
                "publishedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "officialUrl" character varying(500),
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_counselling_announcements" PRIMARY KEY ("id"),
                CONSTRAINT "FK_counselling_announcements_ct" FOREIGN KEY ("counsellingTypeId") REFERENCES "counselling_types"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_announcements_ct" ON "counselling_announcements" ("counsellingTypeId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_counselling_announcements_pub" ON "counselling_announcements" ("publishedAt")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "user_counselling_notification_preferences" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "counsellingTypeId" uuid NOT NULL,
                "nerdUpdates" boolean NOT NULL DEFAULT true,
                "announcements" boolean NOT NULL DEFAULT true,
                "eventReminders" boolean NOT NULL DEFAULT true,
                "videos" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_user_counselling_notif_prefs" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_user_counselling_notif_pref_user_ct" UNIQUE ("userId", "counsellingTypeId"),
                CONSTRAINT "FK_user_counselling_notif_pref_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
                CONSTRAINT "FK_user_counselling_notif_pref_ct" FOREIGN KEY ("counsellingTypeId") REFERENCES "counselling_types"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_user_counselling_notif_pref_user" ON "user_counselling_notification_preferences" ("userId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_user_counselling_notif_pref_ct" ON "user_counselling_notification_preferences" ("counsellingTypeId")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "user_counselling_notification_preferences"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "counselling_announcements"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "counselling_events"`);

        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_counselling_types_region"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_counselling_types_category"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "prospectusUrl"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "registrationUrl"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "websiteUrl"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "iconUrl"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "region"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "counsellingCategory"`);

        await queryRunner.query(`DROP TABLE IF EXISTS "medical_courses"`);

        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "stipendUpdatedFor"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "bondUpdatedFor"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "feeUpdatedFor"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "durationYears"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "degreeTerm"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "hostelFeePeriod"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "hostelFeeMax"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "hostelFeeMin"`);

        await queryRunner.query(`ALTER TABLE "colleges" DROP CONSTRAINT IF EXISTS "FK_colleges_university"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_colleges_university_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_colleges_management_type"`);
        await queryRunner.query(`ALTER TABLE "colleges" DROP COLUMN IF EXISTS "universityId"`);
        await queryRunner.query(`ALTER TABLE "colleges" DROP COLUMN IF EXISTS "localDistinction"`);
        await queryRunner.query(`ALTER TABLE "colleges" DROP COLUMN IF EXISTS "managementType"`);

        await queryRunner.query(`DROP TABLE IF EXISTS "universities"`);
    }
}
