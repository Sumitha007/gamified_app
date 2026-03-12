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
            setFeedback('wrong'); 
            setTimerActive(false);
            toast.error('⏰ Time up!');
            setTimeout(() => moveToNext(), 1500);
        }
        return () => clearTimeout(timerRef.current);
    }, [timerActive, timeLeft]);

    // Check if token exists on component mount
    useEffect(() => {
        if (!token) {
            toast.error('⚠️ Please login to access this feature!');
            navigate('/');
        }
    }, [token, navigate]);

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

    const handleGenerate = async (e) => {
        if (e) e.preventDefault();
        if (!formData.topic.trim()) {
            toast.error('Please enter a topic!');
            return;
        }

        // Check if token exists
        if (!token) {
            toast.error('Please login first!');
            navigate('/');
            return;
        }

        setLoading(true);
        setError('');
        setTextContent('');
        setPhase('reading');

        try {
            const response = await fetch('/api/generate-text', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    subject: formData.subject,
                    topic: formData.topic.trim()
                })
            });

            // Handle token expiration
            if (response.status === 401) {
                toast.error('⚠️ Session expired. Please login again!');
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                navigate('/');
                return;
            }

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to generate content');
            }

            const data = await response.json();
            setTextContent(data.content);
            toast.success('Content generated successfully! 🎉');
        } catch (err) {
            console.error('Error generating text:', err);
            setError(err.message);
            setPhase('form');
            toast.error(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDoneReading = async () => {
        // Check if token exists
        if (!token) {
            toast.error('Please login first!');
            navigate('/');
            return;
        }

        stopSpeaking();
        setLoading(true);
        setError('');
        setPhase('quiz');
        setCurrentQ(0);
        setAnswers({});
        setScore(0);
        setSelectedAnswer(null);
        setFeedback(null);

        try {
            const response = await fetch('/api/generate-quiz', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    subject: formData.subject,
                    chapter: formData.chapter || formData.topic,
                    topic: formData.topic,
                    level: 1
                })
            });

            // Handle token expiration
            if (response.status === 401) {
                toast.error('⚠️ Session expired. Please login again!');
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                navigate('/');
                return;
            }

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to generate quiz');
            }

            const data = await response.json();
            setQuiz(data);
            setTimeLeft(TIMER_SECONDS);
            setTimerActive(true);
            toast.success('Quiz generated! 🎯');
        } catch (err) {
            console.error('Error generating quiz:', err);
            setError(err.message);
            setPhase('reading');
            toast.error(err.message);
        } finally {
            setLoading(false);
        }
    };

    const addXP = (amount) => {
        setXp(prev => {
            const newXp = prev + amount;
            localStorage.setItem('xp', newXp);
            return newXp;
        });
    };

    const handleSelectAnswer = (key) => {
        if (selectedAnswer || feedback) return;
        
        const q = quiz.questions[currentQ];
        const isCorrect = key === q.correct_answer;
        
        setSelectedAnswer(key);
        setFeedback(isCorrect ? 'correct' : 'wrong');
        setTimerActive(false);
        setAnswers(prev => ({ ...prev, [q.id]: key }));

        if (isCorrect) {
            const speedBonus = timeLeft > 20 ? 5 : 0;
            const earned = XP_PER_CORRECT + speedBonus;
            setScore(prev => prev + 1);
            addXP(earned);
            setXpAnimation(`+${earned} XP`);
            setTimeout(() => setXpAnimation(null), 1500);
            toast.success('✅ Correct!');
        } else {
            toast.error('❌ Wrong answer!');
        }

        setTimeout(() => moveToNext(), 1500);
    };

    const moveToNext = () => {
        setShowHint(false);
        setSelectedAnswer(null);
        setFeedback(null);

        if (currentQ + 1 < quiz.questions.length) {
            setCurrentQ(prev => prev + 1);
            setTimeLeft(TIMER_SECONDS);
            setTimerActive(true);
        } else {
            // Quiz complete
            addXP(XP_PER_COMPLETE);
            const newStreak = streak + 1;
            setStreak(newStreak);
            localStorage.setItem('streak', newStreak);
            setEarnedBadges(BADGES.filter(b => b.condition(score + (feedback === 'correct' ? 1 : 0), quiz.questions.length, timeLeft)));
            setPhase('result');
            setTimerActive(false);
            toast.success('🎉 Quiz completed!');
        }
    };

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const resetAll = () => {
        setPhase('form');
        setQuiz(null);
        setTextContent('');
        setAnswers({});
        setScore(0);
        setCurrentQ(0);
        setSelectedAnswer(null);
        setFeedback(null);
        setEarnedBadges([]);
        stopSpeaking();
    };

    const level = getLevel(xp);
    const timerColor = timeLeft > 15 ? '#4caf50' : timeLeft > 7 ? '#ff9800' : '#f44336';

    // XP Bar Component
    const XPBar = () => (
        <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                background: 'white',
                borderRadius: '12px',
                padding: '12px 20px',
                marginBottom: '16px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
            }}
        >
            <span>⚡</span>
            <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontWeight: '700', color: level.color }}>{level.name}</span>
                    <span style={{ color: '#666', fontSize: '0.85rem' }}>{xp} XP</span>
                </div>
                <div style={{ background: '#eee', borderRadius: '99px', height: '6px' }}>
                    <div style={{
                        background: level.color,
                        height: '6px',
                        borderRadius: '99px',
                        width: `${Math.min((xp % 100), 100)}%`,
                        transition: 'width 0.5s'
                    }} />
                </div>
            </div>
            <span>🔥 {streak}</span>
        </motion.div>
    );

    // Form Phase
    if (phase === 'form') return (
        <div className="ai-learn-container">
            <div className="ai-learn-header">
                <button className="back-btn" onClick={() => navigate('/map')}>
                    ← Back to Dashboard
                </button>
                <h1>🤖 AI Learning Assistant</h1>
                <p className="subtitle">Learn any topic with XP rewards!</p>
            </div>

            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{ maxWidth: '500px', margin: '20px auto' }}
            >
                <XPBar />
                
                <motion.form
                    className="input-section"
                    onSubmit={handleGenerate}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                >
                    <div className="input-group">
                        <label htmlFor="standard">Class</label>
                        <select
                            id="standard"
                            name="standard"
                            value={formData.standard}
                            onChange={handleChange}
                            className="subject-select"
                        >
                            {['6', '7', '8', '9', '10'].map(c => (
                                <option key={c} value={c}>Class {c}</option>
                            ))}
                        </select>
                    </div>

                    <div className="input-group">
                        <label htmlFor="subject">Subject</label>
                        <select
                            id="subject"
                            name="subject"
                            value={formData.subject}
                            onChange={handleChange}
                            className="subject-select"
                        >
                            {['Science', 'Mathematics', 'Social Science', 'English'].map(s => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    </div>

                    <div className="input-group">
                        <label htmlFor="chapter">Chapter Name</label>
                        <input
                            id="chapter"
                            name="chapter"
                            type="text"
                            value={formData.chapter}
                            onChange={handleChange}
                            placeholder="e.g., Crop Production"
                            className="topic-input"
                        />
                    </div>

                    <div className="input-group">
                        <label htmlFor="topic">Topic *</label>
                        <input
                            id="topic"
                            name="topic"
                            type="text"
                            value={formData.topic}
                            onChange={handleChange}
                            placeholder="e.g., Photosynthesis"
                            className="topic-input"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        className="generate-btn"
                        disabled={loading || !formData.topic.trim()}
                    >
                        {loading ? (
                            <>
                                <span className="spinner"></span> Loading...
                            </>
                        ) : (
                            <>✨ Start Learning</>
                        )}
                    </button>

                    {error && (
                        <div className="error-message" style={{ marginTop: '15px', padding: '12px', background: '#fee', color: '#c33', borderRadius: '8px' }}>
                            {error}
                        </div>
                    )}
                </motion.form>
            </motion.div>
        </div>
    );

    // Reading Phase
    if (phase === 'reading') return (
        <div className="ai-learn-container">
            <div className="ai-learn-header">
                <button className="back-btn" onClick={() => navigate('/map')}>
                    ← Back
                </button>
                <h1>📚 {formData.topic}</h1>
                <p className="subtitle">{formData.subject} • Class {formData.standard}</p>
            </div>

            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{ maxWidth: '900px', margin: '0 auto', padding: '20px' }}
            >
                <XPBar />

                {loading ? (
                    <div className="loading-animation">
                        <div className="loading-content">
                            <div className="loader"></div>
                            <p>🧠 Analyzing NCERT textbooks...</p>
                        </div>
                    </div>
                ) : (
                    <motion.div 
                        className="content-section"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                            <button
                                onClick={() => speak(textContent)}
                                className="action-btn secondary"
                                style={{
                                    background: isSpeaking ? '#ff9800' : '#667eea',
                                    color: 'white'
                                }}
                            >
                                {isSpeaking ? '🔊 Speaking...' : '🔊 Read Aloud'}
                            </button>
                            {isSpeaking && (
                                <button onClick={stopSpeaking} className="action-btn secondary" style={{ background: '#f44336', color: 'white' }}>
                                    ⏹ Stop
                                </button>
                            )}
                        </div>

                        <div className="content-body" style={{
                            lineHeight: '1.8',
                            fontSize: '1rem',
                            padding: '20px',
                            background: '#f8f9ff',
                            borderRadius: '12px',
                            marginBottom: '24px',
                            whiteSpace: 'pre-wrap'
                        }}>
                            {textContent}
                        </div>

                        <div style={{ textAlign: 'center' }}>
                            <p style={{ marginBottom: '12px', color: '#666' }}>
                                ✅ Done reading? Take the quiz and earn XP! 🎮
                            </p>
                            <button
                                className="generate-btn"
                                onClick={handleDoneReading}
                                style={{
                                    background: 'linear-gradient(135deg, #667eea, #764ba2)',
                                    padding: '14px 30px',
                                    fontSize: '1.1rem'
                                }}
                            >
                                🎯 I'm Done Reading — Start Quiz!
                            </button>
                        </div>
                    </motion.div>
                )}

                {error && (
                    <div className="error-message" style={{ marginTop: '15px', padding: '12px', background: '#fee', color: '#c33', borderRadius: '8px' }}>
                        {error}
                    </div>
                )}
            </motion.div>
        </div>
    );

    // Quiz Phase
    if (phase === 'quiz') {
        if (loading) return (
            <div className="ai-learn-container">
                <div className="loading-animation">
                    <div className="loading-content">
                        <div className="loader"></div>
                        <p>⚡ Generating quiz from NCERT...</p>
                    </div>
                </div>
            </div>
        );

        if (!quiz) return null;

        const q = quiz.questions[currentQ];
        const progress = (currentQ / quiz.questions.length) * 100;

        return (
            <div className="ai-learn-container">
                {xpAnimation && (
                    <motion.div
                        initial={{ opacity: 1, y: 0 }}
                        animate={{ opacity: 0, y: -40 }}
                        transition={{ duration: 1.5 }}
                        style={{
                            position: 'fixed',
                            top: '20px',
                            right: '20px',
                            zIndex: 9999,
                            background: '#4caf50',
                            color: 'white',
                            padding: '10px 20px',
                            borderRadius: '99px',
                            fontWeight: '700',
                            fontSize: '1.2rem'
                        }}
                    >
                        {xpAnimation}
                    </motion.div>
                )}

                <div className="ai-learn-header">
                    <h1>🎯 Quiz Time!</h1>
                    <p className="subtitle">Question {currentQ + 1} of {quiz.questions.length}</p>
                </div>

                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    style={{ maxWidth: '900px', margin: '0 auto', padding: '20px' }}
                >
                    <XPBar />

                    <motion.div
                        className="quiz-section"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        {/* Timer and Progress */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <span style={{ fontWeight: '700', color: '#667eea' }}>
                                Q{currentQ + 1} / {quiz.questions.length}
                            </span>
                            <span style={{ fontWeight: '700', color: '#4caf50' }}>⚡ {xp} XP</span>
                            <div style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '50%',
                                background: `conic-gradient(${timerColor} ${(timeLeft / TIMER_SECONDS) * 360}deg, #eee 0deg)`,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: '700',
                                fontSize: '0.9rem',
                                color: timerColor
                            }}>
                                {timeLeft}
                            </div>
                        </div>

                        {/* Progress Bar */}
                        <div style={{ background: '#eee', borderRadius: '99px', height: '8px', marginBottom: '20px' }}>
                            <div style={{
                                background: 'linear-gradient(135deg, #667eea, #764ba2)',
                                height: '8px',
                                borderRadius: '99px',
                                width: `${progress}%`,
                                transition: 'width 0.4s'
                            }} />
                        </div>

                        {/* Difficulty Badge */}
                        <span className={`difficulty-badge ${q.difficulty?.toLowerCase() || 'medium'}`} style={{
                            padding: '4px 12px',
                            borderRadius: '99px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            background: q.difficulty === 'EASY' ? '#e8f5e9' : q.difficulty === 'MEDIUM' ? '#fff3e0' : '#fce4ec',
                            color: q.difficulty === 'EASY' ? '#2e7d32' : q.difficulty === 'MEDIUM' ? '#e65100' : '#c62828'
                        }}>
                            {q.difficulty || 'MEDIUM'}
                        </span>

                        {/* Question */}
                        <motion.div
                            className="question-card"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                        >
                            <p className="question-text" style={{
                                fontSize: '1.15rem',
                                fontWeight: '700',
                                color: '#1a1a2e',
                                margin: '16px 0',
                                lineHeight: '1.6'
                            }}>
                                {q.question}
                            </p>

                            {/* Options */}
                            <div className="options-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {Object.entries(q.options || {}).map(([key, val]) => {
                                    let bg = '#f5f5f5', border = '2px solid #eee', color = '#1a1a2e';
                                    
                                    if (feedback) {
                                        if (key === q.correct_answer) {
                                            bg = '#e8f5e9';
                                            border = '2px solid #4caf50';
                                            color = '#2e7d32';
                                        } else if (key === selectedAnswer) {
                                            bg = '#fce4ec';
                                            border = '2px solid #f44336';
                                            color = '#c62828';
                                        }
                                    } else if (selectedAnswer === key) {
                                        bg = '#e8eaf6';
                                        border = '2px solid #667eea';
                                    }

                                    return (
                                        <motion.div
                                            key={key}
                                            className="option-item"
                                            onClick={() => handleSelectAnswer(key)}
                                            whileHover={!feedback ? { scale: 1.02 } : {}}
                                            whileTap={!feedback ? { scale: 0.98 } : {}}
                                            style={{
                                                padding: '12px 16px',
                                                borderRadius: '10px',
                                                cursor: feedback ? 'default' : 'pointer',
                                                background: bg,
                                                border: border,
                                                color: color,
                                                fontWeight: '500',
                                                transition: 'all 0.2s'
                                            }}
                                        >
                                            <strong>{key})</strong> {val}
                                        </motion.div>
                                    );
                                })}
                            </div>

                            {/* Feedback */}
                            {feedback && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    style={{
                                        marginTop: '16px',
                                        padding: '12px',
                                        borderRadius: '10px',
                                        textAlign: 'center',
                                        background: feedback === 'correct' ? '#e8f5e9' : '#fce4ec',
                                        color: feedback === 'correct' ? '#2e7d32' : '#c62828',
                                        fontWeight: '700',
                                        fontSize: '1.1rem'
                                    }}
                                >
                                    {feedback === 'correct'
                                        ? '✅ Correct! Well done!'
                                        : `❌ Wrong! Correct: ${q.correct_answer}) ${q.options[q.correct_answer]}`
                                    }
                                </motion.div>
                            )}

                            {/* Hint Button */}
                            {!feedback && (
                                <div style={{ marginTop: '16px', textAlign: 'center' }}>
                                    <button
                                        onClick={() => {
                                            setShowHint(!showHint);
                                            if (!showHint) addXP(-2);
                                        }}
                                        style={{
                                            background: 'none',
                                            border: '1px dashed #667eea',
                                            color: '#667eea',
                                            padding: '6px 16px',
                                            borderRadius: '8px',
                                            cursor: 'pointer',
                                            fontSize: '0.9rem'
                                        }}
                                    >
                                        💡 {showHint ? 'Hide Hint' : 'Show Hint (-2 XP)'}
                                    </button>
                                    {showHint && (
                                        <div style={{
                                            marginTop: '10px',
                                            padding: '10px',
                                            background: '#fff8e1',
                                            borderRadius: '8px',
                                            color: '#e65100',
                                            fontSize: '0.9rem'
                                        }}>
                                            📖 Refer to: <strong>{q.ncert_reference}</strong>
                                        </div>
                                    )}
                                </div>
                            )}
                        </motion.div>
                    </motion.div>
                </motion.div>
            </div>
        );
    }

    // Result Phase
    if (phase === 'result') {
        const total = quiz.questions.length;
        const percentage = Math.round((score / total) * 100);
        const emoji = percentage >= 80 ? '🏆' : percentage >= 60 ? '👍' : '📚';

        return (
            <div className="ai-learn-container">
                <div className="ai-learn-header">
                    <h1>🎉 Quiz Complete!</h1>
                    <p className="subtitle">Great effort!</p>
                </div>

                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="quiz-results"
                    style={{ maxWidth: '900px', margin: '0 auto', padding: '20px', textAlign: 'center' }}
                >
                    <h2 style={{ fontSize: '3rem' }}>{emoji}</h2>
                    <p style={{ fontSize: '2.5rem', fontWeight: '800', color: '#667eea' }}>
                        {score} / {total}
                    </p>
                    <p style={{ fontSize: '1.1rem', color: '#666' }}>{percentage}%</p>

                    {/* XP Summary */}
                    <div style={{
                        background: 'linear-gradient(135deg, #667eea, #764ba2)',
                        color: 'white',
                        borderRadius: '12px',
                        padding: '16px',
                        margin: '16px 0'
                    }}>
                        <p style={{ margin: 0, fontSize: '1.1rem' }}>
                            ⚡ Total XP: <strong>{xp}</strong>
                        </p>
                        <p style={{ margin: '4px 0 0', fontSize: '0.9rem', opacity: 0.9 }}>
                            Level: <strong>{level.name}</strong> | 🔥 Streak: <strong>{streak}</strong>
                        </p>
                    </div>

                    {/* Badges */}
                    {earnedBadges.length > 0 && (
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            style={{ marginBottom: '16px' }}
                        >
                            <p style={{ fontWeight: '700', color: '#1a1a2e' }}>🎖️ Badges Earned:</p>
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                                {earnedBadges.map(b => (
                                    <span
                                        key={b.id}
                                        style={{
                                            background: '#fff3e0',
                                            border: '2px solid #ff9800',
                                            borderRadius: '99px',
                                            padding: '6px 14px',
                                            fontSize: '0.9rem',
                                            fontWeight: '600'
                                        }}
                                    >
                                        {b.label}
                                    </span>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* Performance Message */}
                    <p style={{
                        color: percentage >= 60 ? '#2e7d32' : '#e65100',
                        fontWeight: '600'
                    }}>
                        {percentage >= 80
                            ? '🎉 Excellent! You mastered this topic!'
                            : percentage >= 60
                                ? '👍 Good job! Review a few points.'
                                : '📖 Keep practicing — re-read the topic!'
                        }
                    </p>

                    {/* Answer Review */}
                    <div style={{ textAlign: 'left', marginTop: '24px' }}>
                        <p style={{ fontWeight: '700', color: '#1a1a2e', marginBottom: '12px' }}>
                            📋 Answer Review:
                        </p>
                        {quiz.questions.map((q, i) => (
                            <motion.div
                                key={q.id}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.1 }}
                                style={{
                                    padding: '12px',
                                    marginBottom: '10px',
                                    borderRadius: '8px',
                                    background: answers[q.id] === q.correct_answer ? '#e8f5e9' : '#fce4ec',
                                    borderLeft: `4px solid ${answers[q.id] === q.correct_answer ? '#4caf50' : '#f44336'}`
                                }}
                            >
                                <p style={{ fontWeight: '600', color: '#1a1a2e', margin: '0 0 6px' }}>
                                    Q{i + 1}: {q.question}
                                </p>
                                <p style={{ margin: 0, color: '#555' }}>
                                    Your answer: <strong>{answers[q.id]}) {q.options[answers[q.id]]}</strong>
                                </p>
                                {answers[q.id] !== q.correct_answer && (
                                    <p style={{ color: '#2e7d32', margin: '4px 0 0' }}>
                                        ✅ Correct: <strong>{q.correct_answer}) {q.options[q.correct_answer]}</strong>
                                    </p>
                                )}
                            </motion.div>
                        ))}
                    </div>

                    {/* Action Buttons */}
                    <div style={{
                        display: 'flex',
                        gap: '12px',
                        marginTop: '24px',
                        justifyContent: 'center',
                        flexWrap: 'wrap'
                    }}>
                        <button
                            className="action-btn primary"
                            onClick={() => {
                                setPhase('reading');
                                setAnswers({});
                                setScore(0);
                                setCurrentQ(0);
                                setSelectedAnswer(null);
                                setFeedback(null);
                                setEarnedBadges([]);
                            }}
                        >
                            🔄 Retake Quiz
                        </button>
                        <button
                            className="action-btn secondary"
                            onClick={resetAll}
                        >
                            📚 Learn New Topic
                        </button>
                        <button
                            className="action-btn secondary"
                            onClick={() => navigate('/map')}
                        >
                            🎮 Back to Dashboard
                        </button>
                    </div>
                </motion.div>
            </div>
        );
    }
};

export default AILearnTopic;
