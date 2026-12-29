const mongoose = require('mongoose');

const gradeSchema = new mongoose.Schema({
    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    assignment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Assignment',
        default: null
    },
    marks: {
        type: Number,
        required: true,
        min: 0
    },
    totalMarks: {
        type: Number,
        required: true,
        min: 0
    },
    percentage: {
        type: Number,
        min: 0,
        max: 100
    },
    grade: {
        type: String,
        enum: ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F', 'I'],
        required: true
    },
    remarks: {
        type: String,
        default: ''
    },
    gradedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    isFinal: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

gradeSchema.statics.letterForPercentage = function(percentage) {
    if (percentage >= 97) return 'A+';
    if (percentage >= 93) return 'A';
    if (percentage >= 90) return 'A-';
    if (percentage >= 87) return 'B+';
    if (percentage >= 83) return 'B';
    if (percentage >= 80) return 'B-';
    if (percentage >= 77) return 'C+';
    if (percentage >= 73) return 'C';
    if (percentage >= 70) return 'C-';
    if (percentage >= 60) return 'D';
    return 'F';
};

gradeSchema.pre('validate', function(next) {
    if (this.totalMarks > 0 && this.marks != null) {
        this.percentage = this.marks / this.totalMarks * 100;
        this.grade = this.constructor.letterForPercentage(this.percentage);
    }
    next();
});

// Indexes for faster queries
gradeSchema.index({ student: 1, course: 1 });
gradeSchema.index({ student: 1, createdAt: -1 });
gradeSchema.index({ course: 1, assignment: 1 });

module.exports = mongoose.model('Grade', gradeSchema);