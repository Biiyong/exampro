package models

import "time"

type Role string
const (
	RoleAdmin   Role = "admin"
	RoleTeacher Role = "teacher"
	RoleStudent Role = "student"
)

type Status string
const (
	StatusActive   Status = "active"
	StatusInactive Status = "inactive"
)

type User struct {
	ID           string     `db:"id" json:"id"`
	Username     string     `db:"username" json:"username"`
	Email        string     `db:"email" json:"email"`
	FullName     string     `db:"full_name" json:"fullName"`
	Role         Role       `db:"role" json:"role"`
	Status       Status     `db:"status" json:"status"`
	SchoolID     *string    `db:"school_id" json:"schoolId,omitempty"`
	PasswordHash string     `db:"password_hash" json:"-"`
	CreatedAt    time.Time  `db:"created_at" json:"createdAt"`
	UpdatedAt    time.Time  `db:"updated_at" json:"updatedAt"`
	DeletedAt    *time.Time `db:"deleted_at" json:"deletedAt,omitempty"`
	LastLoginAt  *time.Time `db:"last_login_at" json:"lastLoginAt,omitempty"`
}

type RefreshToken struct {
	ID        string    `db:"id" json:"id"`
	UserID    string    `db:"user_id" json:"userId"`
	Token     string    `db:"token" json:"token"`
	ExpiresAt time.Time `db:"expires_at" json:"expiresAt"`
	Revoked   bool      `db:"revoked" json:"revoked"`
	CreatedAt time.Time `db:"created_at" json:"createdAt"`
	UserAgent *string   `db:"user_agent" json:"userAgent,omitempty"`
	IPAddress *string   `db:"ip_address" json:"ipAddress,omitempty"`
}

type AuditLog struct {
	ID         string    `db:"id" json:"id"`
	UserID     *string   `db:"user_id" json:"userId,omitempty"`
	Username   string    `db:"username" json:"username"`
	Action     string    `db:"action" json:"action"`
	Resource   string    `db:"resource" json:"resource"`
	ResourceID *string   `db:"resource_id" json:"resourceId,omitempty"`
	Details    string    `db:"details" json:"details"`
	IPAddress  string    `db:"ip_address" json:"ipAddress"`
	UserAgent  *string   `db:"user_agent" json:"userAgent,omitempty"`
	CreatedAt  time.Time `db:"created_at" json:"createdAt"`
}

// ==========================================
// TAHAP 2 MODELS
// ==========================================

type QuestionType string
const (
	TypeSingleChoice   QuestionType = "single_choice"
	TypeMultipleChoice QuestionType = "multiple_choice"
	TypeTrueFalse      QuestionType = "true_false"
	TypeEssay          QuestionType = "essay"
)

type QuestionDifficulty string
const (
	DiffEasy   QuestionDifficulty = "easy"
	DiffMedium QuestionDifficulty = "medium"
	DiffHard   QuestionDifficulty = "hard"
)

type QuestionStatus string
const (
	QStatusDraft    QuestionStatus = "draft"
	QStatusActive   QuestionStatus = "active"
	QStatusArchived QuestionStatus = "archived"
)

type ExamStatus string
const (
	ExamDraft     ExamStatus = "draft"
	ExamReady     ExamStatus = "ready"
	ExamLocked    ExamStatus = "locked"
	ExamCompleted ExamStatus = "completed"
	ExamArchived  ExamStatus = "archived"
)

type Subject struct {
	ID         string `db:"id" json:"id"`
	Code       string `db:"code" json:"code"`
	Name       string `db:"name" json:"name"`
	Department string `db:"department" json:"department"`
}

type QuestionOption struct {
	ID         string `db:"id" json:"id"`
	QuestionID string `db:"question_id" json:"questionId,omitempty"`
	Label      string `db:"label" json:"label"`
	Text       string `db:"text" json:"text"`
	OrderIndex int    `db:"order_index" json:"orderIndex"`
}

type Question struct {
	ID           string             `db:"id" json:"id"`
	SubjectID    string             `db:"subject_id" json:"subjectId"`
	SubjectName  string             `db:"subject_name" json:"subjectName"`
	GradeLevel   string             `db:"grade_level" json:"gradeLevel"`
	Major        string             `db:"major" json:"major"`
	Topic        string             `db:"topic" json:"topic"`
	Type         QuestionType       `db:"type" json:"type"`
	QuestionText string             `db:"question_text" json:"questionText"`
	Options      []QuestionOption   `json:"options"`
	Weight       float64            `db:"weight" json:"weight"`
	Difficulty   QuestionDifficulty `db:"difficulty" json:"difficulty"`
	Status       QuestionStatus     `db:"status" json:"status"`
	AuthorID     string             `db:"author_id" json:"authorId"`
	AuthorName   string             `db:"author_name" json:"authorName"`
	CreatedAt    time.Time          `db:"created_at" json:"createdAt"`
	UpdatedAt    time.Time          `db:"updated_at" json:"updatedAt"`
	DeletedAt    *time.Time         `db:"deleted_at" json:"deletedAt,omitempty"`
}

type AnswerKey struct {
	QuestionID       string    `db:"question_id" json:"questionId"`
	CorrectOptionIDs []string  `json:"correctOptionIds"`
	EssayRubric      *string   `db:"essay_rubric" json:"essayRubric,omitempty"`
	ScoringMethod    string    `db:"scoring_method" json:"scoringMethod"`
	Explanation      *string   `db:"explanation" json:"explanation,omitempty"`
	UpdatedAt        time.Time `db:"updated_at" json:"updatedAt"`
	UpdatedBy        string    `db:"updated_by" json:"updatedBy"`
}

type Exam struct {
	ID               string     `db:"id" json:"id"`
	Title            string     `db:"title" json:"title"`
	Description      string     `db:"description" json:"description"`
	SubjectID        string     `db:"subject_id" json:"subjectId"`
	SubjectName      string     `db:"subject_name" json:"subjectName"`
	TargetGrade      string     `db:"target_grade" json:"targetGrade"`
	TeacherID        string     `db:"teacher_id" json:"teacherId"`
	TeacherName      string     `db:"teacher_name" json:"teacherName"`
	QuestionIDs      []string   `json:"questionIds"`
	TotalQuestions   int        `db:"total_questions" json:"totalQuestions"`
	TotalWeight      float64    `db:"total_weight" json:"totalWeight"`
	DurationMinutes  int        `db:"duration_minutes" json:"durationMinutes"`
	PassingScore     float64    `db:"passing_score" json:"passingScore"`
	ShuffleQuestions bool       `db:"shuffle_questions" json:"shuffleQuestions"`
	ShuffleOptions   bool       `db:"shuffle_options" json:"shuffleOptions"`
	ReviewPolicy       string     `db:"review_policy" json:"reviewPolicy"`
	AutoPublishResults bool       `db:"auto_publish_results" json:"autoPublishResults"`
	ExamPasswordHash   *string    `db:"exam_password_hash" json:"-"`
	HasExamPassword    bool       `json:"hasExamPassword"`
	Status             ExamStatus `db:"status" json:"status"`
	IsLocked           bool       `db:"is_locked" json:"isLocked"`
	LockedAt           *time.Time `db:"locked_at" json:"lockedAt,omitempty"`
	CreatedAt          time.Time  `db:"created_at" json:"createdAt"`
	UpdatedAt          time.Time  `db:"updated_at" json:"updatedAt"`
	DeletedAt          *time.Time `db:"deleted_at" json:"deletedAt,omitempty"`
}

type LoginRequest struct {
	Identifier string `json:"identifier" binding:"required"`
	Password   string `json:"password" binding:"required"`
}

type CreateUserRequest struct {
	Username string  `json:"username" binding:"required"`
	Email    string  `json:"email" binding:"required,email"`
	FullName string  `json:"fullName" binding:"required"`
	Role     Role    `json:"role" binding:"required"`
	Status   Status  `json:"status"`
	SchoolID *string `json:"schoolId"`
	Password string  `json:"password" binding:"required,min=6"`
}

type UpdateUserRequest struct {
	FullName *string `json:"fullName"`
	Email    *string `json:"email"`
	Role     *Role   `json:"role"`
	SchoolID *string `json:"schoolId"`
	Status   *Status `json:"status"`
}

type UpdateStatusRequest struct {
	Status Status `json:"status" binding:"required"`
}

type ResetPasswordRequest struct {
	NewPassword string `json:"newPassword" binding:"required,min=6"`
}

type UpdateProfileRequest struct {
	FullName        *string `json:"fullName"`
	Email           *string `json:"email"`
	SchoolID        *string `json:"schoolId"`
	CurrentPassword *string `json:"currentPassword"`
	NewPassword     *string `json:"newPassword"`
}

// ==========================================
// TAHAP 3 MODELS: JADWAL & ATTEMPTS
// ==========================================

type ScheduleStatus string
const (
	ScheduleStatusScheduled ScheduleStatus = "scheduled"
	ScheduleStatusActive    ScheduleStatus = "active"
	ScheduleStatusClosed    ScheduleStatus = "closed"
	ScheduleStatusArchived  ScheduleStatus = "archived"
)

type AttemptStatus string
const (
	AttemptInProgress     AttemptStatus = "in_progress"
	AttemptSubmitted      AttemptStatus = "submitted"
	AttemptTimedOut       AttemptStatus = "timed_out"
	AttemptForceSubmitted AttemptStatus = "force_submitted"
)

type ExamSchedule struct {
	ID                 string         `db:"id" json:"id"`
	ExamID             string         `db:"exam_id" json:"examId"`
	ExamTitle          string         `db:"exam_title" json:"examTitle"`
	SubjectName        string         `db:"subject_name" json:"subjectName"`
	SessionName        string         `db:"session_name" json:"sessionName"`
	TargetClasses      []string       `json:"targetClasses"`
	AssignedStudentIDs []string       `json:"assignedStudentIds"`
	StartTime          time.Time      `db:"start_time" json:"startTime"`
	EndTime            time.Time      `db:"end_time" json:"endTime"`
	DurationMinutes    int            `db:"duration_minutes" json:"durationMinutes"`
	Token              string         `db:"token" json:"token"`
	RequireToken       bool           `db:"require_token" json:"requireToken"`
	ExamPasswordHash   *string        `db:"exam_password_hash" json:"-"`
	HasExamPassword    bool           `json:"hasExamPassword"`
	Status             ScheduleStatus `db:"status" json:"status"`
	ProctorName        string         `db:"proctor_name" json:"proctorName"`
	ProctorID          string         `db:"proctor_id" json:"proctorId"`
	CreatedAt          time.Time      `db:"created_at" json:"createdAt"`
	UpdatedAt          time.Time      `db:"updated_at" json:"updatedAt"`
	DeletedAt          *time.Time     `db:"deleted_at" json:"deletedAt,omitempty"`
}

type StudentAnswerRecord struct {
	QuestionID        string     `json:"questionId"`
	SelectedOptionIDs []string   `json:"selectedOptionIds"`
	EssayAnswer       string     `json:"essayAnswer"`
	IsDoubtful        bool       `json:"isDoubtful"`
	SavedAt           time.Time  `json:"savedAt"`
	ClientUpdatedAt   *time.Time `json:"clientUpdatedAt,omitempty"`
}

type StudentExamAttempt struct {
	ID              string                         `db:"id" json:"id"`
	ScheduleID      string                         `db:"schedule_id" json:"scheduleId"`
	ExamID          string                         `db:"exam_id" json:"examId"`
	ExamTitle       string                         `db:"exam_title" json:"examTitle"`
	StudentID       string                         `db:"student_id" json:"studentId"`
	StudentName     string                         `db:"student_name" json:"studentName"`
	StudentSchoolID string                         `db:"student_school_id" json:"studentSchoolId"`
	StudentClass    string                         `db:"student_class" json:"studentClass"`
	StartedAt       time.Time                      `db:"started_at" json:"startedAt"`
	ExpiresAt       time.Time                      `db:"expires_at" json:"expiresAt"`
	SubmittedAt     *time.Time                     `db:"submitted_at" json:"submittedAt,omitempty"`
	Status          AttemptStatus                  `db:"status" json:"status"`
	Answers         map[string]StudentAnswerRecord `json:"answers"`
	QuestionOrder   []string                       `json:"questionOrder"`
	ViolationsCount int                            `db:"violations_count" json:"violationsCount"`
	TotalScore      *float64                       `db:"total_score" json:"totalScore,omitempty"`
	MaxScore        *float64                       `db:"max_score" json:"maxScore,omitempty"`
	Percentage      *float64                       `db:"percentage" json:"percentage,omitempty"`
	IsPassed        *bool                          `db:"is_passed" json:"isPassed,omitempty"`
	ClientIP        string                         `db:"client_ip" json:"clientIp"`
	UserAgent       *string                        `db:"user_agent" json:"userAgent,omitempty"`
	CreatedAt       time.Time                      `db:"created_at" json:"createdAt"`
	UpdatedAt       time.Time                      `db:"updated_at" json:"updatedAt"`
}

// ==========================================
// TAHAP 4 MODELS: PENILAIAN, HASIL & MONITORING
// ==========================================

type GradingStatus string

const (
	GradingStatusNotGraded            GradingStatus = "not_graded"
	GradingStatusGradingInProgress    GradingStatus = "grading_in_progress"
	GradingStatusWaitingEssayGrading  GradingStatus = "waiting_essay_grading"
	GradingStatusReadyToPublish       GradingStatus = "ready_to_publish"
	GradingStatusPublished            GradingStatus = "published"
)

type ExamResult struct {
	ID                   string        `db:"id" json:"id"`
	AttemptID            string        `db:"attempt_id" json:"attemptId"`
	ScheduleID           string        `db:"schedule_id" json:"scheduleId"`
	ExamID               string        `db:"exam_id" json:"examId"`
	StudentID            string        `db:"student_id" json:"studentId"`
	StudentName          string        `db:"student_name" json:"studentName"`
	StudentSchoolID      string        `db:"student_school_id" json:"studentSchoolId"`
	StudentClass         string        `db:"student_class" json:"studentClass"`
	SubjectName          string        `db:"subject_name" json:"subjectName"`
	ExamTitle            string        `db:"exam_title" json:"examTitle"`
	SessionName          string        `db:"session_name" json:"sessionName"`
	StartedAt            time.Time     `db:"started_at" json:"startedAt"`
	SubmittedAt          time.Time     `db:"submitted_at" json:"submittedAt"`
	TotalPointsEarned    float64       `db:"total_points_earned" json:"totalPointsEarned"`
	TotalPointsMax       float64       `db:"total_points_max" json:"totalPointsMax"`
	FinalScore           *float64      `db:"final_score" json:"finalScore,omitempty"`
	Percentage           *float64      `db:"percentage" json:"percentage,omitempty"`
	IsPassed             *bool         `db:"is_passed" json:"isPassed,omitempty"`
	PassingScore         float64       `db:"passing_score" json:"passingScore"`
	GradingStatus        GradingStatus `db:"grading_status" json:"gradingStatus"`
	IsPublished          bool          `db:"is_published" json:"isPublished"`
	PublishedAt          *time.Time    `db:"published_at" json:"publishedAt,omitempty"`
	PublishedBy          *string       `db:"published_by" json:"publishedBy,omitempty"`
	HasEssay             bool          `db:"has_essay" json:"hasEssay"`
	UnreviewedEssayCount int           `db:"unreviewed_essay_count" json:"unreviewedEssayCount"`
	CorrectCount         int           `db:"correct_count" json:"correctCount"`
	WrongCount           int           `db:"wrong_count" json:"wrongCount"`
	EmptyCount           int           `db:"empty_count" json:"emptyCount"`
	CreatedAt            time.Time     `db:"created_at" json:"createdAt"`
	UpdatedAt            time.Time     `db:"updated_at" json:"updatedAt"`
}

type QuestionScore struct {
	ID                string       `db:"id" json:"id"`
	ExamResultID      string       `db:"exam_result_id" json:"examResultId"`
	AttemptID         string       `db:"attempt_id" json:"attemptId"`
	QuestionID        string       `db:"question_id" json:"questionId"`
	QuestionNumber    int          `db:"question_number" json:"questionNumber"`
	QuestionText      string       `db:"question_text" json:"questionText"`
	QuestionType      QuestionType `db:"question_type" json:"questionType"`
	Weight            float64      `db:"weight" json:"weight"`
	PointsEarned      float64      `db:"points_earned" json:"pointsEarned"`
	IsCorrect         *bool        `db:"is_correct" json:"isCorrect,omitempty"`
	SelectedOptionIDs []string     `json:"selectedOptionIds"`
	EssayAnswer       string       `db:"essay_answer" json:"essayAnswer"`
	CorrectOptionIDs  []string     `json:"correctOptionIds,omitempty"`
	ScoringMethod     string       `db:"scoring_method" json:"scoringMethod"`
	IsManuallyGraded  bool         `db:"is_manually_graded" json:"isManuallyGraded"`
	TeacherNotes      *string      `db:"teacher_notes" json:"teacherNotes,omitempty"`
	GradedBy          *string      `db:"graded_by" json:"gradedBy,omitempty"`
	GradedAt          *time.Time   `db:"graded_at" json:"gradedAt,omitempty"`
}

type EssayGrade struct {
	ID              string     `db:"id" json:"id"`
	ExamResultID    string     `db:"exam_result_id" json:"examResultId"`
	AttemptID       string     `db:"attempt_id" json:"attemptId"`
	QuestionID      string     `db:"question_id" json:"questionId"`
	StudentID       string     `db:"student_id" json:"studentId"`
	StudentName     string     `db:"student_name" json:"studentName"`
	StudentSchoolID string     `db:"student_school_id" json:"studentSchoolId"`
	StudentClass    string     `db:"student_class" json:"studentClass"`
	ExamID          string     `db:"exam_id" json:"examId"`
	ExamTitle       string     `db:"exam_title" json:"examTitle"`
	SubjectName     string     `db:"subject_name" json:"subjectName"`
	QuestionNumber  int        `db:"question_number" json:"questionNumber"`
	QuestionText    string     `db:"question_text" json:"questionText"`
	StudentAnswer   string     `db:"student_answer" json:"studentAnswer"`
	MaxScore        float64    `db:"max_score" json:"maxScore"`
	ScoreGiven      *float64   `db:"score_given" json:"scoreGiven,omitempty"`
	Feedback        string     `db:"feedback" json:"feedback"`
	Status          string     `db:"status" json:"status"` // 'pending', 'draft', 'graded'
	GradedBy        *string    `db:"graded_by" json:"gradedBy,omitempty"`
	GradedByName    *string    `db:"graded_by_name" json:"gradedByName,omitempty"`
	GradedAt        *time.Time `db:"graded_at" json:"gradedAt,omitempty"`
	Rubric          *string    `db:"rubric" json:"rubric,omitempty"`
	CreatedAt       time.Time  `db:"created_at" json:"createdAt"`
	UpdatedAt       time.Time  `db:"updated_at" json:"updatedAt"`
}

type GradePublication struct {
	ID              string     `db:"id" json:"id"`
	ExamID          string     `db:"exam_id" json:"examId"`
	ScheduleID      string     `db:"schedule_id" json:"scheduleId"`
	ExamResultID    *string    `db:"exam_result_id" json:"examResultId,omitempty"`
	PublishedBy     string     `db:"published_by" json:"publishedBy"`
	PublishedByName string     `db:"published_by_name" json:"publishedByName"`
	PublishedRole   string     `db:"published_role" json:"publishedRole"`
	PublishedAt     time.Time  `db:"published_at" json:"publishedAt"`
	Status          string     `db:"status" json:"status"`
	Notes           *string    `db:"notes" json:"notes,omitempty"`
}

type GradeChangeLog struct {
	ID            string     `db:"id" json:"id"`
	ExamResultID  string     `db:"exam_result_id" json:"examResultId"`
	AttemptID     string     `db:"attempt_id" json:"attemptId"`
	StudentID     string     `db:"student_id" json:"studentId"`
	StudentName   string     `db:"student_name" json:"studentName"`
	ExamID        string     `db:"exam_id" json:"examId"`
	ExamTitle     string     `db:"exam_title" json:"examTitle"`
	PreviousScore *float64   `db:"previous_score" json:"previousScore,omitempty"`
	NewScore      float64    `db:"new_score" json:"newScore"`
	Reason        string     `db:"reason" json:"reason"`
	ChangedBy     string     `db:"changed_by" json:"changedBy"`
	ChangedByName string     `db:"changed_by_name" json:"changedByName"`
	ChangedByRole string     `db:"changed_by_role" json:"changedByRole"`
	CreatedAt     time.Time  `db:"created_at" json:"createdAt"`
}


