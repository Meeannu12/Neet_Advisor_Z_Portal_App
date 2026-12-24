import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware.js';
import { HttpLoggingInterceptor } from './common/interceptors/http-logging.interceptor.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { UsersModule } from './modules/users/users.module.js';
import { RedisModule } from './redis/redis.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ContactRequestsModule } from './modules/contact-requests/contact-requests.module.js';
import { UserDevicesModule } from './modules/user-devices/user-devices.module.js';
import { CoursesModule } from './modules/courses/courses.module.js';
import { StorageModule } from './modules/storage/storage.module.js';
import { LanguagesModule } from './modules/languages/languages.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { CounsellingTypesModule } from './modules/counselling-types/counselling-types.module.js';
import { VideosModule } from './modules/videos/videos.module.js';
import { CollegesModule } from './modules/colleges/colleges.module.js';
import { InstitutesModule } from './modules/institutes/institutes.module.js';
import { ExploreCoursesModule } from './modules/explore-courses/explore-courses.module.js';
import { UniversitiesModule } from './modules/universities/universities.module.js';
import { CounsellingsModule } from './modules/counsellings/counsellings.module.js';
import { ToolsModule } from './modules/tools/tools.module.js';
import { ResourcesModule } from './modules/resources/resources.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { ChoiceListsModule } from './modules/choice-lists/choice-lists.module.js';
import { InsightsModule } from './modules/insights/insights.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { AdminUiModule } from './modules/admin-ui/admin-ui.module.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],

      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        url: configService.get<string>('DATABASE_URL'),

        autoLoadEntities: true,

        synchronize: false,

        retryAttempts: 3,
        retryDelay: 3000,
      }),
    }),

    UsersModule,
    CoursesModule,
    StorageModule,
    LanguagesModule,
    SessionsModule,
    CategoriesModule,
    CounsellingTypesModule,
    VideosModule,
    CollegesModule,
    InstitutesModule,
    ExploreCoursesModule,
    UniversitiesModule,
    CounsellingsModule,
    ToolsModule,
    ResourcesModule,
    MediaModule,
    ChoiceListsModule,
    InsightsModule,
    NotificationsModule,
    AdminUiModule,
    HealthModule,
    RedisModule,
    AuthModule,
    ContactRequestsModule,
    UserDevicesModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpLoggingInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
