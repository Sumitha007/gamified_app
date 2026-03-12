import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import './AILearnTopic.css';

const TIMER_SECONDS = 30;
const XP_PER_CORRECT = 10;
const XP_PER_COMPLETE = 20;

const BADGES = [
  { id: 'first_quiz', label: '🎉 First Quiz!', condition: (score, total) => true },
  { id: 'perfect', label: '🏆 Perfect Score!', condition: (score, total) => score === total },
  { id: 'half', label: '⭐ Half Way!', condition: (score, total) => score >= total / 2 },
  { id: 'speed', label: '⚡ Speed Learner!', condition: (score, total, timeLeft) => timeLeft > 15 },
];

const LEVELS = [
  { name: 'Beginner', min: 0, color: '#aaa' },
  { name: 'Scholar', min: 50, color: '#4caf50' },
  { name: 'Expert', min: 150, color: '#2196f3' },
  { name: 'Master', min: 300, color: '#9c27b0' },
  { name: 'Legend', min: 500, color: '#ff9800' },
];

const getLevel = (xp) => [...LEVELS].reverse().find(l => xp >= l.min) || LEVELS[0];

const AILearnTopic = () => {
    const { token } = useAuth();
    const navigate = useNavigate();
    
    const [formData, setFormData] = useState({ standard: '8', subject: 'Science', chapter: '', topic: '' });
    const [phase, setPhase] = useState('form');
    const [loading, setLoading] = useState(false);
    const [textContent, setTextContent] = useState('');
    const [quiz, setQuiz] = useState(null);
    const [error, setError] = useState('');
    const [currentQ, setCurrentQ] = useState(0);
    const [answers, setAnswers] = useState({});
    const [selectedAnswer, setSelectedAnswer] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [score, setScore] = useState(0);
    const [showHint, setShowHint] = useState(false);
    const [timeLeft, setTimeLeft] = useState(TIMER_SECONDS);
    const [timerActive, setTimerActive] = useState(false);
    const [xp, setXp] = useState(() => parseInt(localStorage.getItem('xp') || '0'));
    const [earnedBadges, setEarnedBadges] = useState([]);
    const [xpAnimation, setXpAnimation] = useState(null);
    const [streak, setStreak] = useState(() => parseInt(localStorage.getItem('streak') || '0'));
    const [isSpeaking, setIsSpeaking] = useState(false);
    const timerRef = useRef(null);

    useEffect(() => {
        if (timerActive && timeLeft > 0) {
            timerRef.current = setTimeout(() => setTimeLeft(t => t - 1), 1000);
        } else if (timerActive && timeLeft === 0) {
            setFeedback('wrong'); setTimerActive(false);
            setTimeout(() => moveToNext(), 1500);
        }
        return () => clearTimeout(timerRef.current);
    }, [timerActive, timeLeft]);

    const speak = (text) => {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(text);
            u.rate = 0.9;
            u.onstart = () => setIsSpeaking(true);
            u.onend = () => setIsSpeaking(false);
            window.speechSynthesis.speak(u);
        }
    };

    const stopSpeaking = () => { 
        window.speechSynthesis.cancel(); 
        setIsSpeaking(false); 
    };

    const handleGenerate = async () => {
        if (!topic.trim()) {
            toast.error('Please enter a topic!');
            return;
        }

        setLoading(true);
        setContent(null);

        try {
            const response = await axios.post(
                '/api/generate-text',
                {
                    subject: subject,
                    topic: topic.trim()
                },
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (response.data.status === 'success') {
                setContent(response.data);
                toast.success('Content generated successfully! 🎉');
            } else {
                toast.error(response.data.error || 'Failed to generate content');
            }
        } catch (error) {
            console.error('Error generating text:', error);
            toast.error(error.response?.data?.error || 'Failed to generate content. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter') {
            handleGenerate();
        }
    };

    const handleTakeQuiz = async () => {
        if (!content) {
            toast.error('Please generate content first!');
            return;
        }

        setQuizLoading(true);
        setQuiz(null);
        setAnswers({});
        setQuizSubmitted(false);
        setScore(null);

        try {
            console.log('Generating quiz for:', { subject: content.subject, topic: content.topic });
            
            const response = await axios.post(
                '/api/generate-quiz',
                {
                    subject: content.subject,
                    chapter: content.topic,
                    topic: content.topic,
                    level: 1
                },
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            console.log('Quiz response:', response.data);
            
            // Debug: Check quiz structure
            if (response.data && response.data.questions) {
                console.log(`✅ Received ${response.data.questions.length} questions`);
                response.data.questions.forEach((q, i) => {
                    console.log(`Question ${i + 1}:`, {
                        id: q.id,
                        question: q.question || '⚠️ NO QUESTION TEXT',
                        hasOptions: !!q.options,
                        optionsCount: q.options ? Object.keys(q.options).length : 0,
                        difficulty: q.difficulty
                    });
                });
            } else {
                console.error('⚠️ Invalid quiz data structure:', response.data);
            }
            
            setQuiz(response.data);
            toast.success('Quiz generated! 🎯');
            
            // Scroll to quiz section
            setTimeout(() => {
                document.querySelector('.quiz-section')?.scrollIntoView({ behavior: 'smooth' });
            }, 100);
        } catch (error) {
            console.error('Error generating quiz:', error);
            toast.error(error.response?.data?.error || 'Failed to generate quiz. Please try again.');
        } finally {
            setQuizLoading(false);
        }
    };

    const handleSubmitQuiz = () => {
        if (!quiz) return;

        let correctCount = 0;
        quiz.questions.forEach((q) => {
            if (answers[q.id] === q.correct_answer) {
                correctCount++;
            }
        });

        setScore(correctCount);
        setQuizSubmitted(true);
        toast.success(`Quiz submitted! You scored ${correctCount}/${quiz.questions.length}`);
        
        // Scroll to results
        setTimeout(() => {
            document.querySelector('.quiz-results')?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
    };

    return (
        <div className="ai-learn-container">
            <div className="ai-learn-header">
                <button className="back-btn" onClick={() => navigate('/map')}>
                    ← Back
                </button>
                <h1>🤖 AI Learning Assistant</h1>
                <p className="subtitle">Learn any topic from your NCERT textbooks!</p>
            </div>

            <motion.div 
                className="input-section"
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
            >
                <div className="input-group">
                    <label htmlFor="subject">Subject</label>
                    <select 
                        id="subject"
                        value={subject} 
                        onChange={(e) => setSubject(e.target.value)}
                        className="subject-select"
                    >
                        <option value="Science">Science</option>
                        <option value="Math">Math</option>
                        <option value="Social Science">Social Science</option>
                    </select>
                </div>

                <div className="input-group">
                    <label htmlFor="topic">Topic</label>
                    <input
                        id="topic"
                        type="text"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="e.g., Photosynthesis, Algebra, Democracy..."
                        className="topic-input"
                        disabled={loading}
                    />
                </div>

                <button 
                    onClick={handleGenerate} 
                    className="generate-btn"
                    disabled={loading || !topic.trim()}
                >
                    {loading ? (
                        <>
                            <span className="spinner"></span>
                            Generating...
                        </>
                    ) : (
                        <>
                            <span>✨</span> Generate Content
                        </>
                    )}
                </button>
            </motion.div>

            {loading && (
                <motion.div 
                    className="loading-animation"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <div className="loading-content">
                        <div className="loader"></div>
                        <p>🧠 Analyzing NCERT textbooks...</p>
                        <p className="loading-sub">Generating comprehensive explanation for you!</p>
                    </div>
                </motion.div>
            )}

            {content && !loading && (
                <motion.div 
                    className="content-section"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5 }}
                >
                    <div className="content-header">
                        <h2>📚 {content.topic}</h2>
                        <div className="content-meta">
                            <span className="badge">{content.subject}</span>
                            <span className="badge">Class {content.standard}</span>
                            <span className="badge source-badge">📖 {content.source}</span>
                        </div>
                    </div>

                    <div className="content-body">
                        <div className="content-text">
                            {content.content.split('\n\n').map((paragraph, index) => (
                                <p key={index}>{paragraph}</p>
                            ))}
                        </div>
                    </div>

                    <div className="content-actions">
                        <button 
                            className="action-btn quiz-btn"
                            onClick={handleTakeQuiz}
                            disabled={quizLoading}
                            style={{
                                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                color: 'white',
                                fontWeight: 'bold',
                                fontSize: '1.1rem'
                            }}
                        >
                            {quizLoading ? (
                                <>
                                    <span className="spinner"></span>
                                    Generating Quiz...
                                </>
                            ) : (
                                <>
                                    🎯 Take Quiz
                                </>
                            )}
                        </button>
                        <button 
                            className="action-btn primary"
                            onClick={() => {
                                setTopic('');
                                setContent(null);
                                setQuiz(null);
                                setAnswers({});
                                setQuizSubmitted(false);
                                setScore(null);
                            }}
                        >
                            📝 Learn Another Topic
                        </button>
                        <button 
                            className="action-btn secondary"
                            onClick={() => navigate('/map')}
                        >
                            🎮 Go to Dashboard
                        </button>
                    </div>
                </motion.div>
            )}

            {quiz && !quizSubmitted && (
                <motion.div 
                    className="quiz-section"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                >
                    <div className="quiz-header">
                        <h2>🎯 Quiz Time!</h2>
                        <p className="quiz-subtitle">Answer all {quiz.questions?.length || 0} questions to test your knowledge</p>
                        <div className="quiz-progress">
                            <div className="progress-bar-container">
                                <div 
                                    className="progress-bar-fill" 
                                    style={{ 
                                        width: `${(Object.keys(answers).length / (quiz.questions?.length || 1)) * 100}%` 
                                    }}
                                ></div>
                            </div>
                            <p className="progress-text">
                                {Object.keys(answers).length} / {quiz.questions?.length || 0} answered
                            </p>
                        </div>
                    </div>

                    <div className="questions-container">
                        {quiz.questions?.map((q, index) => (
                            <motion.div 
                                key={q.id} 
                                className="question-card"
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.1 }}
                            >
                                <div className="question-header">
                                    <span className="question-number">❓ Question {index + 1} of {quiz.questions?.length}</span>
                                    <span className={`difficulty-badge ${q.difficulty?.toLowerCase()}`}>
                                        {q.difficulty || 'MEDIUM'}
                                    </span>
                                </div>
                                <div className="question-text-wrapper">
                                    {q.question ? (
                                        <p className="question-text">
                                            {q.question}
                                        </p>
                                    ) : (
                                        <div className="question-text" style={{ 
                                            color: '#dc3545', 
                                            fontStyle: 'italic',
                                            background: '#fff3cd',
                                            padding: '15px',
                                            borderRadius: '8px',
                                            border: '2px dashed #ffc107'
                                        }}>
                                            ⚠️ Question text missing from backend. Based on options, the question appears to be about: 
                                            <br/><strong>"{Object.values(q.options || {})[0] || 'this topic'}"</strong>
                                            <br/><br/>
                                            <small style={{ opacity: 0.8 }}>
                                                Please answer based on the options provided below.
                                            </small>
                                        </div>
                                    )}
                                </div>
                                <div className="options-list">
                                    {Object.entries(q.options || {}).map(([key, value]) => (
                                        <motion.div
                                            key={key}
                                            className={`option-item ${answers[q.id] === key ? 'selected' : ''}`}
                                            onClick={() => setAnswers({ ...answers, [q.id]: key })}
                                            whileHover={{ scale: 1.02 }}
                                            whileTap={{ scale: 0.98 }}
                                        >
                                            <span className="option-label">{key}</span>
                                            <span className="option-text">{value}</span>
                                            {answers[q.id] === key && (
                                                <span className="check-icon">✓</span>
                                            )}
                                        </motion.div>
                                    ))}
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    <div className="quiz-actions">
                        <button 
                            className="submit-quiz-btn"
                            onClick={handleSubmitQuiz}
                            disabled={Object.keys(answers).length < (quiz.questions?.length || 0)}
                        >
                            {Object.keys(answers).length < (quiz.questions?.length || 0) 
                                ? `Answer all questions (${Object.keys(answers).length}/${quiz.questions?.length || 0})`
                                : '✅ Submit Quiz'
                            }
                        </button>
                    </div>
                </motion.div>
            )}

            {quizSubmitted && quiz && score !== null && (
                <motion.div 
                    className="quiz-results"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5 }}
                >
                    <div className="results-header">
                        <h2>📊 Quiz Results</h2>
                        <div className="score-display">
                            <span className="score-number">{score}</span>
                            <span className="score-divider">/</span>
                            <span className="score-total">{quiz.questions?.length || 0}</span>
                        </div>
                        <p className="score-percentage">
                            {Math.round((score / (quiz.questions?.length || 1)) * 100)}%
                        </p>
                    </div>

                    <div className="answers-review">
                        {quiz.questions?.map((q, index) => {
                            const userAnswer = answers[q.id];
                            const isCorrect = userAnswer === q.correct_answer;
                            
                            return (
                                <div key={q.id} className={`answer-card ${isCorrect ? 'correct' : 'incorrect'}`}>
                                    <div className="answer-header">
                                        <span className="question-number">Q{index + 1}</span>
                                        <span className={`result-icon ${isCorrect ? 'correct' : 'incorrect'}`}>
                                            {isCorrect ? '✅' : '❌'}
                                        </span>
                                    </div>
                                    <p className="question-text">{q.question}</p>
                                    <div className="answer-details">
                                        <p className="user-answer">
                                            <strong>Your answer:</strong> {userAnswer}) {q.options[userAnswer]}
                                        </p>
                                        {!isCorrect && (
                                            <p className="correct-answer">
                                                <strong>Correct answer:</strong> {q.correct_answer}) {q.options[q.correct_answer]}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="results-actions">
                        <button 
                            className="action-btn quiz-btn"
                            onClick={handleTakeQuiz}
                            style={{
                                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                color: 'white'
                            }}
                        >
                            🔄 Retake Quiz
                        </button>
                        <button 
                            className="action-btn primary"
                            onClick={() => {
                                setTopic('');
                                setContent(null);
                                setQuiz(null);
                                setAnswers({});
                                setQuizSubmitted(false);
                                setScore(null);
                            }}
                        >
                            📝 Learn New Topic
                        </button>
                    </div>
                </motion.div>
            )}

            {!content && !loading && (
                <div className="example-topics">
                    <h3>💡 Example Topics</h3>
                    <div className="topics-grid">
                        <div className="example-card" onClick={() => setTopic('Photosynthesis')}>
                            <span className="icon">🌱</span>
                            <span>Photosynthesis</span>
                        </div>
                        <div className="example-card" onClick={() => setTopic('Electricity')}>
                            <span className="icon">⚡</span>
                            <span>Electricity</span>
                        </div>
                        <div className="example-card" onClick={() => setTopic('Periodic Table')}>
                            <span className="icon">🧪</span>
                            <span>Periodic Table</span>
                        </div>
                        <div className="example-card" onClick={() => setTopic('Democracy')}>
                            <span className="icon">🗳️</span>
                            <span>Democracy</span>
                        </div>
                        <div className="example-card" onClick={() => setTopic('Algebra')}>
                            <span className="icon">🔢</span>
                            <span>Algebra</span>
                        </div>
                        <div className="example-card" onClick={() => setTopic('Cell Structure')}>
                            <span className="icon">🔬</span>
                            <span>Cell Structure</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AILearnTopic;
