-- إزالة قسم الاجتماعات بالكامل من قاعدة الإنجاز.
-- تُحذف الجداول وسياساتها وفهارسها واشتراكات Realtime تلقائياً مع CASCADE،
-- ثم تُحذف الدالة المساعدة التي كانت تستخدمها السياسات.
-- ملفات الهجرات القديمة تُترك كما هي للسجل التاريخي.

DROP TABLE IF EXISTS public.meeting_messages CASCADE;
DROP TABLE IF EXISTS public.meeting_members CASCADE;
DROP TABLE IF EXISTS public.meetings CASCADE;

DROP FUNCTION IF EXISTS public.is_meeting_member(uuid, uuid);
