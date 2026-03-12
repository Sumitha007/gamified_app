import React, { useState, useEffect } from 'react';
import '../../pages/Dashboard.css';

const QuizGenerator = ({ autoTopic = null, autoSubject = null, autoChapter = null }) => {
    const [formData, setFormData] = useState({
        standard: 'Class 8',
        subject: autoSubject || 'Science',
        chapter: autoChapter || '',
        topic: autoTopic || ''
    });

    const [phase, setPhase] = useState('form');
    const [loading, setLoading] = useState(false);
    const [textContent, setTextContent] = useState('');
    const [generatedQuiz, setGeneratedQuiz] = useState(null);
    const [error, setError] = useState('');
    const [answers, setAnswers] = useState({});
    const [score, setScore] = useState(null);

    const token = localStorage.getItem('token');

    useEffect(() => {
        if (autoTopic && autoSubject) {
            setFormData(prev => ({
                ...prev,
                subject: autoSubject,
                chapter: autoChapter || autoTopic,
                topic: autoTopic
            }));
            handleGenerateText(autoSubject, autoTopic);
        }
    }, [autoTopic, autoSubject]);

    const handleGenerateText = async (subject, topic, e) => {
        if (e) e.preventDefault();
        
        console.log('📖 Generate Text called with:', { subject, topic, formData });
        
        setLoading(true);
        setError('');
        setTextContent('');
        setPhase('reading');

        try {
            const textData = {
                subject: subject || formData.subject,
                topic: topic || formData.topic
            };
            
            console.log('Sending text generation request:', textData);
            
            const response = await fetch('http://localhost:5000/api/generate-text', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(textData)
            });

            console.log('Text response status:', response.status);

            if (!response.ok) {
                const errData = await response.json().catch(() => ({ error: `Server error: ${response.status}` }));
                console.error('Text generation error:', errData);
                throw new Error(errData.error || `Failed to generate text (Status: ${response.status})`);
            }

            const data = await response.json();
            console.log('Text generated successfully, length:', data.content.length);
            setTextContent(data.content);
        } catch (err) {
            console.error('Error in handleGenerateText:', err);
            const errorMsg = err.message || 'Network error. Please check if the server is running.';
            setError(errorMsg);
            setPhase('form');
        } finally {
            setLoading(false);
        }
    };

    const handleDoneReading = async () => {
        console.log('🎯 Take Quiz button clicked!');
        console.log('Form data:', formData);
        
        setLoading(true);
        setError('');
        setPhase('quiz');

        try {
            const quizData = {
                subject: formData.subject,
                chapter: formData.chapter || formData.topic,
                topic: formData.topic,
                level: 1
            };
            
            console.log('Sending quiz request:', quizData);
            
            const response = await fetch('http://localhost:5000/api/generate-quiz', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(quizData)
            });

            console.log('Quiz response status:', response.status);

            if (!response.ok) {
                const errData = await response.json();
                console.error('Quiz generation error:', errData);
                throw new Error(errData.error || 'Failed to generate quiz');
            }

            const data = await response.json();
            console.log('Quiz generated successfully:', data);
            
            // Debug: Check quiz structure
            if (data && data.questions) {
                console.log(`✅ Received ${data.questions.length} questions`);
                data.questions.forEach((q, i) => {
                    console.log(`Question ${i + 1}:`, {
                        id: q.id,
                        question: q.question || '⚠️ NO QUESTION TEXT',
                        hasOptions: !!q.options,
                        optionsCount: q.options ? Object.keys(q.options).length : 0,
                        difficulty: q.difficulty,
                        fullObject: q
                    });
                });
            }
            
            setGeneratedQuiz(data);
            setAnswers({});
            setScore(null);
        } catch (err) {
            console.error('Error in handleDoneReading:', err);
            setError(err.message);
            setPhase('reading');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmitQuiz = () => {
        let correct = 0;
        generatedQuiz.questions.forEach((q) => {
            if (answers[q.id] === q.correct_answer) correct++;
        });
        setScore(correct);
        setPhase('result');
    };

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    // Debug logging
    useEffect(() => {
        console.log('QuizGenerator state:', { 
            phase, 
            loading, 
            hasTextContent: !!textContent, 
            hasQuiz: !!generatedQuiz,
            error 
        });
    }, [phase, loading, textContent, generatedQuiz, error]);

    if (phase === 'form') {
        return (
            <div className="quiz-generator-container">
                <div className="glass-card generator-form-card">
                    <h2>✨ NCERT AI Learning</h2>
                    <p>Enter a topic to learn from your NCERT textbook — quiz auto-generates after reading!</p>

                    <form onSubmit={(e) => handleGenerateText(null, null, e)}>
                        <div className="form-group">
                            <label>Class</label>
                            <select name="standard" value={formData.standard} onChange={handleChange}>
                                <option value="6">Class 6</option>
                                <option value="7">Class 7</option>
                                <option value="8">Class 8</option>
                                <option value="9">Class 9</option>
                                <option value="10">Class 10</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label>Subject</label>
                            <select name="subject" value={formData.subject} onChange={handleChange}>
                                <option value="Science">Science</option>
                                <option value="Mathematics">Mathematics</option>
                                <option value="Social Science">Social Science</option>
                                <option value="English">English</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label>Topic</label>
                            <input
                                type="text"
                                name="topic"
                                value={formData.topic}
                                onChange={handleChange}
                                placeholder="e.g. Red Blood Cell, Photosynthesis, Electricity"
                                required
                            />
                        </div>

                        <button type="submit" className="generate-btn" disabled={loading}>
                            {loading ? '🔮 Loading...' : '✨ Generate Content'}
                        </button>

                        {error && <div className="error-message">{error}</div>}
                    </form>
                </div>
            </div>
        );
    }

    if (phase === 'reading') {
        return (
            <div className="quiz-generator-container">
                <div className="glass-card results-card">
                    <div className="results-header">
                        <h3>📚 {formData.topic}</h3>
                        <span className="badge">{formData.subject}</span>
                    </div>

                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '40px' }}>
                            <div className="spinner" />
                            <p>🧠 Analyzing NCERT textbooks...</p>
                            <p style={{ fontSize: '0.85rem', color: '#888' }}>Generating explanation for you!</p>
                        </div>
                    ) : textContent ? (
                        <>
                            <div style={{
                                lineHeight: '1.8',
                                fontSize: '1rem',
                                padding: '20px',
                                background: '#f8f9ff',
                                borderRadius: '12px',
                                marginBottom: '24px',
                                whiteSpace: 'pre-wrap',
                                maxHeight: '400px',
                                overflowY: 'auto'
                            }}>
                                {textContent}
                            </div>

                            <div style={{ textAlign: 'center', padding: '20px 0' }}>
                                <p style={{ marginBottom: '16px', color: '#666', fontSize: '1.1rem', fontWeight: '500' }}>
                                    ✅ Done reading? Test your knowledge!
                                </p>
                                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                                    <button
                                        className="generate-btn"
                                        onClick={handleDoneReading}
                                        disabled={loading}
                                        style={{ 
                                            background: 'linear-gradient(135deg, #667eea, #764ba2)',
                                            padding: '14px 28px',
                                            fontSize: '1.1rem',
                                            fontWeight: 'bold',
                                            cursor: loading ? 'not-allowed' : 'pointer',
                                            opacity: loading ? 0.6 : 1,
                                            border: 'none',
                                            borderRadius: '8px',
                                            color: 'white'
                                        }}
                                    >
                                        {loading ? '⏳ Generating Quiz...' : '🎯 Take Quiz'}
                                    </button>
                                    <button
                                        className="generate-btn"
                                        onClick={() => {
                                            setPhase('form');
                                            setTextContent('');
                                            setError('');
                                        }}
                                        disabled={loading}
                                        style={{ 
                                            background: 'linear-gradient(135deg, #f093fb, #f5576c)',
                                            padding: '14px 28px',
                                            fontSize: '1.1rem',
                                            fontWeight: 'bold',
                                            cursor: loading ? 'not-allowed' : 'pointer',
                                            opacity: loading ? 0.6 : 1,
                                            border: 'none',
                                            borderRadius: '8px',
                                            color: 'white'
                                        }}
                                    >
                                        🔄 Try Different Topic
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div style={{ textAlign: 'center', padding: '40px' }}>
                            <p>No content available. Please try again.</p>
                        </div>
                    )}

                    {error && <div className="error-message">{error}</div>}
                </div>
            </div>
        );
    }

    if (phase === 'quiz') {
        console.log('Rendering quiz phase. generatedQuiz:', generatedQuiz);
        console.log('Loading:', loading);
        console.log('Has questions:', generatedQuiz?.questions?.length);
        
        return (
            <div className="quiz-generator-container">
                <div className="glass-card results-card">
                    <div className="results-header">
                        <h3>🎯 Quiz: {formData.topic}</h3>
                        <span className="badge">10 Questions</span>
                    </div>

                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '40px' }}>
                            <div className="spinner" />
                            <p>⚡ Generating your quiz from NCERT...</p>
                        </div>
                    ) : generatedQuiz && generatedQuiz.questions ? (
                        <>
                            <div style={{ 
                                backgroundColor: '#e8f5e9', 
                                padding: '10px', 
                                margin: '10px 0', 
                                borderRadius: '5px',
                                fontSize: '0.9rem'
                            }}>
                                ✅ Quiz loaded with {generatedQuiz.questions.length} questions
                            </div>
                            <div className="questions-grid">
                                {generatedQuiz.questions.map((q, index) => (
                                    <div key={q.id || index} className="question-card" style={{
                                        border: answers[q.id] ? '2px solid #667eea' : '2px solid #eee',
                                        borderRadius: '12px',
                                        padding: '16px',
                                        marginBottom: '16px',
                                        backgroundColor: 'white'
                                    }}>
                                        <div className="q-header">
                                            <span className={`difficulty ${q.difficulty?.toLowerCase()}`} style={{ color: '#fff' }}>
                                                {q.difficulty || 'EASY'}
                                            </span>
                                            <span className="q-num" style={{ color: '#333' }}>Q{index + 1}</span>
                                        </div>
                                        <p style={{ 
                                            fontWeight: '600', 
                                            margin: '10px 0',
                                            fontSize: '1.15rem',
                                            color: '#1a1a2e',
                                            lineHeight: '1.6',
                                            minHeight: '40px',
                                            textAlign: 'left'
                                        }}>
                                            {q.question || '[Question text missing]'}
                                        </p>
                                        <div className="options-list">
                                            {q.options && Object.entries(q.options).map(([key, val]) => (
                                                <div
                                                    key={key}
                                                    onClick={() => setAnswers({ ...answers, [q.id]: key })}
                                                    style={{
                                                        padding: '12px 16px',
                                                        margin: '8px 0',
                                                        borderRadius: '8px',
                                                        cursor: 'pointer',
                                                        background: answers[q.id] === key ? '#667eea' : '#f5f5f5',
                                                        color: answers[q.id] === key ? '#ffffff' : '#000000',
                                                        transition: 'all 0.2s',
                                                        border: answers[q.id] === key ? '2px solid #667eea' : '2px solid #e0e0e0'
                                                    }}
                                                >
                                                    <strong style={{ color: 'inherit' }}>{key}:</strong> {val}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <button
                                className="generate-btn"
                                onClick={handleSubmitQuiz}
                                disabled={Object.keys(answers).length < generatedQuiz.questions.length}
                                style={{ width: '100%', marginTop: '20px' }}
                            >
                                {Object.keys(answers).length < generatedQuiz.questions.length
                                    ? `Answer all questions (${Object.keys(answers).length}/${generatedQuiz.questions.length})`
                                    : '✅ Submit Quiz'}
                            </button>
                        </>
                    ) : (
                        <div style={{ textAlign: 'center', padding: '40px' }}>
                            <p>⚠️ No quiz data available. Please try again.</p>
                            <button 
                                className="generate-btn" 
                                onClick={() => setPhase('reading')}
                                style={{ marginTop: '20px' }}
                            >
                                🔙 Go Back
                            </button>
                        </div>
                    )}

                    {error && <div className="error-message">{error}</div>}
                </div>
            </div>
        );
    }

    if (phase === 'result') {
        const total = generatedQuiz.questions.length;
        const percentage = Math.round((score / total) * 100);
        const emoji = percentage >= 80 ? '🏆' : percentage >= 60 ? '👍' : '📚';

        return (
            <div className="quiz-generator-container">
                <div className="glass-card results-card" style={{ textAlign: 'center' }}>
                    <h2 style={{ fontSize: '3rem' }}>{emoji}</h2>
                    <h3>Quiz Complete!</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#667eea' }}>
                        {score} / {total}
                    </p>
                    <p style={{ fontSize: '1.2rem', color: '#666' }}>{percentage}% Score</p>

                    <p style={{ margin: '16px 0', color: percentage >= 60 ? 'green' : 'orange' }}>
                        {percentage >= 80
                            ? '🎉 Excellent! You mastered this topic!'
                            : percentage >= 60
                            ? '👍 Good job! Review a few points.'
                            : '📖 Keep practicing — re-read the topic!'}
                    </p>

                    <div style={{ textAlign: 'left', marginTop: '24px' }}>
                        {generatedQuiz.questions.map((q, i) => (
                            <div key={q.id} style={{
                                padding: '12px',
                                marginBottom: '10px',
                                borderRadius: '8px',
                                background: answers[q.id] === q.correct_answer ? '#e8f5e9' : '#ffeaea',
                                borderLeft: `4px solid ${answers[q.id] === q.correct_answer ? 'green' : 'red'}`
                            }}>
                                <p style={{ fontWeight: '600' }}>Q{i + 1}: {q.question}</p>
                                <p>Your answer: <strong>{answers[q.id]}) {q.options[answers[q.id]]}</strong></p>
                                {answers[q.id] !== q.correct_answer && (
                                    <p style={{ color: 'green' }}>
                                        ✅ Correct: <strong>{q.correct_answer}) {q.options[q.correct_answer]}</strong>
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>

                    <div style={{ display: 'flex', gap: '12px', marginTop: '24px', justifyContent: 'center' }}>
                        <button className="generate-btn" onClick={() => {
                            setPhase('reading');
                            setAnswers({});
                            setScore(null);
                        }}>
                            🔄 Re-read Topic
                        </button>
                        <button className="generate-btn" onClick={() => {
                            setPhase('form');
                            setGeneratedQuiz(null);
                            setTextContent('');
                            setAnswers({});
                            setScore(null);
                        }} style={{ background: 'linear-gradient(135deg, #f093fb, #f5576c)' }}>
                            📚 New Topic
                        </button>
                    </div>
                </div>
            </div>
        );
    }
};

export default QuizGenerator;