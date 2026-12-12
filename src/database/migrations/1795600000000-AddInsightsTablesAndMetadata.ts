import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInsightsTablesAndMetadata1795600000000 implements MigrationInterface {
    name = 'AddInsightsTablesAndMetadata1795600000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. CounsellingType section metadata for grouped counselling pickers
        await queryRunner.query(`
            ALTER TABLE "counselling_types"
            ADD COLUMN IF NOT EXISTS "section" character varying(100)
        `);

        // 2. CollegeSeat extended stipend, course/degree classification, remarks, and deductions
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "stipendYear2" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "stipendYear3" integer`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "courseType" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "degreeType" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "feeRemarks" text`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "stipendRemarks" text`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "bondRemarks" text`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "deductionDetails" jsonb`);
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "remarks" text`);

        // 3. ClosingRank rankType support (AIR vs STATE)
        await queryRunner.query(`
            ALTER TABLE "closing_ranks"
            ADD COLUMN IF NOT EXISTS "rankType" character varying(20) NOT NULL DEFAULT 'AIR'
        `);
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_closing_ranks_rankType"
            ON "closing_ranks" ("rankType")
        `);
        await queryRunner.query(`DROP INDEX IF EXISTS "UQ_closing_ranks_composite"`);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_closing_ranks_composite"
            ON "closing_ranks" ("collegeSeatId", "sessionId", "round", "candidateCategory", "rankType")
        `);

        // 4. seat_allotments table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "seat_allotments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "collegeSeatId" uuid NOT NULL,
                "sessionId" uuid NOT NULL,
                "round" character varying(20) NOT NULL,
                "candidateCategory" character varying(20) NOT NULL,
                "rankType" character varying(20) NOT NULL DEFAULT 'AIR',
                "allottedRank" integer NOT NULL,
                "vacancies" integer,
                "remarks" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_seat_allotments_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_seat_allotments_composite"
            ON "seat_allotments" ("collegeSeatId", "sessionId", "round", "candidateCategory", "rankType", "allottedRank")
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_allotments_collegeSeatId" ON "seat_allotments" ("collegeSeatId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_allotments_sessionId" ON "seat_allotments" ("sessionId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_allotments_round" ON "seat_allotments" ("round")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_allotments_candidateCategory" ON "seat_allotments" ("candidateCategory")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_allotments_rankType" ON "seat_allotments" ("rankType")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_allotments_allottedRank" ON "seat_allotments" ("allottedRank")`);

        await queryRunner.query(`
            ALTER TABLE "seat_allotments"
            ADD CONSTRAINT "FK_seat_allotments_collegeSeatId"
            FOREIGN KEY ("collegeSeatId") REFERENCES "college_seats"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "seat_allotments"
            ADD CONSTRAINT "FK_seat_allotments_sessionId"
            FOREIGN KEY ("sessionId") REFERENCES "sessions"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);

        // 5. seat_matrices table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "seat_matrices" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "collegeSeatId" uuid NOT NULL,
                "sessionId" uuid NOT NULL,
                "round" character varying(20) NOT NULL,
                "candidateCategory" character varying(20) NOT NULL,
                "totalSeats" integer NOT NULL,
                "availableSeats" integer,
                "allottedSeats" integer,
                "vacancies" integer,
                "remarks" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_seat_matrices_id" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_seat_matrices_composite"
            ON "seat_matrices" ("collegeSeatId", "sessionId", "round", "candidateCategory")
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_matrices_collegeSeatId" ON "seat_matrices" ("collegeSeatId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_matrices_sessionId" ON "seat_matrices" ("sessionId")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_matrices_round" ON "seat_matrices" ("round")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_seat_matrices_candidateCategory" ON "seat_matrices" ("candidateCategory")`);

        await queryRunner.query(`
            ALTER TABLE "seat_matrices"
            ADD CONSTRAINT "FK_seat_matrices_collegeSeatId"
            FOREIGN KEY ("collegeSeatId") REFERENCES "college_seats"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "seat_matrices"
            ADD CONSTRAINT "FK_seat_matrices_sessionId"
            FOREIGN KEY ("sessionId") REFERENCES "sessions"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "seat_matrices"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "seat_allotments"`);

        await queryRunner.query(`DROP INDEX IF EXISTS "UQ_closing_ranks_composite"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_closing_ranks_rankType"`);
        await queryRunner.query(`ALTER TABLE "closing_ranks" DROP COLUMN IF EXISTS "rankType"`);
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS "UQ_closing_ranks_composite"
            ON "closing_ranks" ("collegeSeatId", "sessionId", "round", "candidateCategory")
        `);

        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "remarks"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "deductionDetails"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "bondRemarks"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "stipendRemarks"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "feeRemarks"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "degreeType"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "courseType"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "stipendYear3"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "stipendYear2"`);
        await queryRunner.query(`ALTER TABLE "counselling_types" DROP COLUMN IF EXISTS "section"`);
    }
}

