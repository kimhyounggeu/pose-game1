class PoseMatchingGame {
    constructor() {
        this.detector = null;
        this.video = null;
        this.canvas = null;
        this.ctx = null;
        this.isGameRunning = false;
        this.currentLevel = 1;
        this.totalLevels = 4;
        this.startTime = null;
        this.timerInterval = null;
        this.poseImages = ['image/1.jpg', 'image/2.jpg', 'image/3.jpg', 'image/4.jpg'];
        this.targetPoseKeypoints = null;
        this.currentPoseKeypoints = null;
        
        this.init();
    }

    async init() {
        this.video = document.getElementById('webcam');
        this.canvas = document.getElementById('poseCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // TensorFlow.js 포즈 감지 모델 초기화
        await this.initializePoseDetection();
        
        // 이벤트 리스너 설정
        this.setupEventListeners();
        
        // UI 초기화
        this.updateUI();
    }

    async initializePoseDetection() {
        try {
            // MediaPipe Pose 모델 로드
            const model = poseDetection.SupportedModels.MoveNet;
            const detectorConfig = {
                modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING
            };
            
            this.detector = await poseDetection.createDetector(model, detectorConfig);
            console.log('포즈 감지 모델이 로드되었습니다.');
        } catch (error) {
            console.error('포즈 감지 모델 로드 실패:', error);
            alert('포즈 감지 모델을 로드할 수 없습니다. 페이지를 새로고침해주세요.');
        }
    }

    setupEventListeners() {
        document.getElementById('startBtn').addEventListener('click', () => this.startGame());
        document.getElementById('resetBtn').addEventListener('click', () => this.resetGame());
        document.getElementById('playAgainBtn').addEventListener('click', () => this.resetGame());
    }

    async startGame() {
        if (this.isGameRunning) return;

        try {
            // 웹캠 접근
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: 640, 
                    height: 480,
                    facingMode: 'user'
                } 
            });
            
            this.video.srcObject = stream;
            this.video.play();
            
            this.isGameRunning = true;
            this.startTime = Date.now();
            this.startTimer();
            
            // 포즈 감지 시작
            this.detectPose();
            
            // 목표 포즈 분석
            await this.analyzeTargetPose();
            
            document.getElementById('startBtn').disabled = true;
            document.getElementById('startBtn').textContent = '게임 진행 중...';
            
        } catch (error) {
            console.error('웹캠 접근 실패:', error);
            alert('웹캠에 접근할 수 없습니다. 카메라 권한을 확인해주세요.');
        }
    }

    async analyzeTargetPose() {
        const targetImg = document.getElementById('targetPose');
        
        // 이미지가 로드될 때까지 대기
        await new Promise((resolve) => {
            if (targetImg.complete) {
                resolve();
            } else {
                targetImg.onload = resolve;
            }
        });

        try {
            // 목표 이미지에서 포즈 감지
            const poses = await this.detector.estimatePoses(targetImg);
            if (poses.length > 0) {
                this.targetPoseKeypoints = poses[0].keypoints;
                console.log('목표 포즈 분석 완료');
            }
        } catch (error) {
            console.error('목표 포즈 분석 실패:', error);
        }
    }

    async detectPose() {
        if (!this.isGameRunning) return;

        try {
            // 현재 웹캠 프레임에서 포즈 감지
            const poses = await this.detector.estimatePoses(this.video);
            
            if (poses.length > 0) {
                this.currentPoseKeypoints = poses[0].keypoints;
                this.drawPose(this.currentPoseKeypoints);
                this.calculateSimilarity();
            }
            
            // 다음 프레임 감지
            requestAnimationFrame(() => this.detectPose());
            
        } catch (error) {
            console.error('포즈 감지 오류:', error);
            requestAnimationFrame(() => this.detectPose());
        }
    }

    drawPose(keypoints) {
        if (!keypoints) return;

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.strokeStyle = '#00FF00';
        this.ctx.lineWidth = 3;
        this.ctx.fillStyle = '#FF0000';

        // 키포인트 그리기
        keypoints.forEach(keypoint => {
            if (keypoint.score > 0.3) {
                this.ctx.beginPath();
                this.ctx.arc(keypoint.x, keypoint.y, 5, 0, 2 * Math.PI);
                this.ctx.fill();
            }
        });

        // 포즈 연결선 그리기
        this.drawPoseConnections(keypoints);
    }

    drawPoseConnections(keypoints) {
        const connections = [
            ['nose', 'left_eye'], ['nose', 'right_eye'],
            ['left_eye', 'left_ear'], ['right_eye', 'right_ear'],
            ['left_shoulder', 'right_shoulder'],
            ['left_shoulder', 'left_elbow'], ['right_shoulder', 'right_elbow'],
            ['left_elbow', 'left_wrist'], ['right_elbow', 'right_wrist'],
            ['left_shoulder', 'left_hip'], ['right_shoulder', 'right_hip'],
            ['left_hip', 'right_hip'],
            ['left_hip', 'left_knee'], ['right_hip', 'right_knee'],
            ['left_knee', 'left_ankle'], ['right_knee', 'right_ankle']
        ];

        connections.forEach(([start, end]) => {
            const startPoint = keypoints.find(kp => kp.name === start);
            const endPoint = keypoints.find(kp => kp.name === end);
            
            if (startPoint && endPoint && startPoint.score > 0.3 && endPoint.score > 0.3) {
                this.ctx.beginPath();
                this.ctx.moveTo(startPoint.x, startPoint.y);
                this.ctx.lineTo(endPoint.x, endPoint.y);
                this.ctx.stroke();
            }
        });
    }

    calculateSimilarity() {
        if (!this.targetPoseKeypoints || !this.currentPoseKeypoints) return;

        let totalSimilarity = 0;
        let validKeypoints = 0;

        // 주요 키포인트들의 위치 비교
        const importantKeypoints = [
            'nose', 'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
            'left_wrist', 'right_wrist', 'left_hip', 'right_hip', 'left_knee', 'right_knee'
        ];

        importantKeypoints.forEach(keypointName => {
            const targetKp = this.targetPoseKeypoints.find(kp => kp.name === keypointName);
            const currentKp = this.currentPoseKeypoints.find(kp => kp.name === keypointName);

            if (targetKp && currentKp && targetKp.score > 0.3 && currentKp.score > 0.3) {
                // 위치 거리 계산 (정규화된 좌표)
                const distance = Math.sqrt(
                    Math.pow(targetKp.x - currentKp.x, 2) + 
                    Math.pow(targetKp.y - currentKp.y, 2)
                );
                
                // 거리를 유사도로 변환 (0-100%)
                const similarity = Math.max(0, 100 - (distance / 10));
                totalSimilarity += similarity;
                validKeypoints++;
            }
        });

        if (validKeypoints > 0) {
            const averageSimilarity = totalSimilarity / validKeypoints;
            this.updateProgress(averageSimilarity);
            
            // 80% 이상 일치하면 다음 레벨로
            if (averageSimilarity >= 80) {
                this.nextLevel();
            }
        }
    }

    updateProgress(similarity) {
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        const clampedSimilarity = Math.max(0, Math.min(100, similarity));
        
        progressFill.style.width = `${clampedSimilarity}%`;
        progressText.textContent = `${Math.round(clampedSimilarity)}%`;
        
        // 색상 변경
        if (clampedSimilarity >= 80) {
            progressFill.style.background = 'linear-gradient(90deg, #4CAF50, #8BC34A)';
        } else if (clampedSimilarity >= 60) {
            progressFill.style.background = 'linear-gradient(90deg, #FF9800, #FFC107)';
        } else {
            progressFill.style.background = 'linear-gradient(90deg, #F44336, #FF5722)';
        }
    }

    nextLevel() {
        this.currentLevel++;
        
        if (this.currentLevel > this.totalLevels) {
            this.completeGame();
        } else {
            this.loadNextLevel();
        }
    }

    loadNextLevel() {
        const targetPose = document.getElementById('targetPose');
        targetPose.src = this.poseImages[this.currentLevel - 1];
        
        document.getElementById('currentLevel').textContent = this.currentLevel;
        
        // 진행률 초기화
        this.updateProgress(0);
        
        // 목표 포즈 재분석
        setTimeout(() => this.analyzeTargetPose(), 1000);
    }

    completeGame() {
        this.isGameRunning = false;
        this.stopTimer();
        
        const totalTime = this.formatTime(Date.now() - this.startTime);
        document.getElementById('totalTime').textContent = totalTime;
        
        document.getElementById('gameComplete').classList.remove('hidden');
        
        // 웹캠 정지
        if (this.video.srcObject) {
            this.video.srcObject.getTracks().forEach(track => track.stop());
        }
    }

    resetGame() {
        this.isGameRunning = false;
        this.currentLevel = 1;
        this.stopTimer();
        
        // 웹캠 정지
        if (this.video.srcObject) {
            this.video.srcObject.getTracks().forEach(track => track.stop());
        }
        
        // UI 초기화
        this.updateUI();
        this.updateProgress(0);
        
        document.getElementById('gameComplete').classList.add('hidden');
        document.getElementById('startBtn').disabled = false;
        document.getElementById('startBtn').textContent = '게임 시작';
        
        // 캔버스 초기화
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    updateUI() {
        document.getElementById('currentLevel').textContent = this.currentLevel;
        document.getElementById('totalLevels').textContent = this.totalLevels;
        document.getElementById('timer').textContent = '00:00';
    }

    startTimer() {
        this.timerInterval = setInterval(() => {
            if (this.startTime) {
                const elapsed = Date.now() - this.startTime;
                document.getElementById('timer').textContent = this.formatTime(elapsed);
            }
        }, 1000);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    formatTime(milliseconds) {
        const seconds = Math.floor(milliseconds / 1000);
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
}

// 게임 시작
document.addEventListener('DOMContentLoaded', () => {
    new PoseMatchingGame();
}); 