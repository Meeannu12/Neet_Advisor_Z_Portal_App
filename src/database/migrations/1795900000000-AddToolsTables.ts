import { MigrationInterface, QueryRunner } from "typeorm";

export class AddToolsTables1795900000000 implements MigrationInterface {
    name = 'AddToolsTables1795900000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "candidate_allotments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "counsellingTypeId" uuid NOT NULL,
                "sessionId" uuid NOT NULL,
                "courseId" uuid,
                "collegeId" uuid,
                "collegeSeatId" uuid,
                "candidateKey" character varying(120),
                "round" character varying(20) NOT NULL,
                "aiRank" integer,
                "stateRank" integer,
                "quotaName" character varying(100),
                "categoryName" character varying(50),
                "instituteName" character varying(255),
                "state" character varying(100),
                "instituteType" character varying(30),
                "programName" character varying(150),
                "courseType" character varying(50),
                "degreeType" character varying(50),
                "admitted" boolean,
                "admissionStatus" character varying(40),
                "joinedStatus" character varying(40),
                "isUnallottedMeritCandidate" boolean NOT NULL DEFAULT false,
                "isPublished" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_candidate_allotments" PRIMARY KEY ("id"),
                CONSTRAINT "FK_candidate_allotments_ct" FOREIGN KEY ("counsellingTypeId") REFERENCES "counselling_types"("id") ON DELETE CASCADE,
                CONSTRAINT "FK_candidate_allotments_session" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE RESTRICT,
                CONSTRAINT "FK_candidate_allotments_course" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL,
                CONSTRAINT "FK_candidate_allotments_college" FOREIGN KEY ("collegeId") REFERENCES "colleges"("id") ON DELETE SET NULL,
                CONSTRAINT "FK_candidate_allotments_seat" FOREIGN KEY ("collegeSeatId") REFERENCES "college_seats"("id") ON DELETE SET NULL
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_candidate_allotments_ct_sess_round" ON "candidate_allotments" ("counsellingTypeId", "sessionId", "round")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_candidate_allotments_candidate_key" ON "candidate_allotments" ("candidateKey")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_candidate_allotments_ai_rank" ON "candidate_allotments" ("aiRank")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_candidate_allotments_state_rank" ON "candidate_allotments" ("stateRank")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_candidate_allotments_state" ON "candidate_allotments" ("state")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_candidate_allotments_published" ON "candidate_allotments" ("isPublished")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "seat_increases" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "sessionId" uuid NOT NULL,
                "courseId" uuid,
                "collegeId" uuid,
                "collegeSeatId" uuid,
                "state" character varying(100) NOT NULL,
                "instituteName" character varying(255) NOT NULL,
                "instituteShortName" character varying(120),
                "instituteType" character varying(30),
                "programName" character varying(150) NOT NULL,
                "courseType" character varying(50),
                "degreeType" character varying(50),
                "fromSeats" integer NOT NULL,
                "toSeats" integer NOT NULL,
                "increase" integer NOT NULL,
                "remarks" text,
                "isPublished" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_seat_increases" PRIMARY KEY ("id"),
                CONSTRAINT "FK_seat_increases_session" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE RESTRICT,
                CONSTRAINT "FK_seat_increases_course" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL,
                CONSTRAINT "FK_seat_increases_college" FOREIGN KEY ("collegeId") REFERENCES "colleges"("id") ON DELETE SET NULL,
                CONSTRAINT "FK_seat_increases_seat" FOREIGN KEY ("collegeSeatId") REFERENCES "college_seats"("id") ON DELETE SET NULL
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_increases_session" ON "seat_increases" ("sessionId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_increases_course" ON "seat_increases" ("courseId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_increases_state" ON "seat_increases" ("state")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_increases_published" ON "seat_increases" ("isPublished")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "merit_list_entries" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "counsellingTypeId" uuid NOT NULL,
                "sessionId" uuid NOT NULL,
                "courseId" uuid,
                "listType" character varying(60) NOT NULL,
                "listTypeName" character varying(120) NOT NULL,
                "round" character varying(20) NOT NULL DEFAULT '1',
                "serialNumber" integer NOT NULL,
                "rollNumber" character varying(60) NOT NULL,
                "marks" double precision,
                "allIndiaRank" integer,
                "stateRank" integer,
                "categories" jsonb NOT NULL DEFAULT '[]',
                "isPublished" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_merit_list_entries" PRIMARY KEY ("id"),
                CONSTRAINT "FK_merit_list_ct" FOREIGN KEY ("counsellingTypeId") REFERENCES "counselling_types"("id") ON DELETE CASCADE,
                CONSTRAINT "FK_merit_list_session" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE RESTRICT,
                CONSTRAINT "FK_merit_list_course" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_merit_list_scope" ON "merit_list_entries" ("counsellingTypeId", "sessionId", "listType", "round")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_merit_list_roll" ON "merit_list_entries" ("rollNumber")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_merit_list_ai_rank" ON "merit_list_entries" ("allIndiaRank")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_merit_list_published" ON "merit_list_entries" ("isPublished")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "tool_saved_filters" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "toolType" character varying(40) NOT NULL,
                "name" character varying(120) NOT NULL,
                "filters" jsonb NOT NULL DEFAULT '{}',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_tool_saved_filters" PRIMARY KEY ("id"),
                CONSTRAINT "FK_tool_saved_filters_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_tool_saved_filters_user_type" ON "tool_saved_filters" ("userId", "toolType")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "tool_saved_filters"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "merit_list_entries"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "seat_increases"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "candidate_allotments"`);
    }
}
