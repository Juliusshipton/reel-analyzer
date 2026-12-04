// Engagement algorithm configuration
const LIKE_WEIGHT = 1;
const COMMENT_WEIGHT = 3;
const ABSOLUTE_MIN_VIEWS = 1000;
const VIEW_THRESHOLD_FACTOR = 0.1;
const HALF_LIFE_DAYS = 14;
const MAX_VIDEO_AGE_DAYS = 21;
const MS_PER_DAY = 1000 * 60 * 60 * 24


export interface EngagementInput {
    views: number;
    likes: number;
    comments: number;
    publishedOn: Date;
}

export interface EngagementResult {
    engagementRate: number;
    weightedEngagementScore: number;
    trendingScore: number;
    recencyMultiplier: number;
}

/**
 * Calculates the basic and weighted engagement of a video.
 */
export function calculateEngagement(
    video: EngagementInput,
    now: number = Date.now()
): EngagementResult {
    const { views, likes, comments, publishedOn } = video;
    const ageInDays = calculateVideoAge(publishedOn, now);
    const recencyMultiplier = calculateRecencyMultiplier(ageInDays);

    // Prevent division by zero
    if (views <= 0) {
        return {
            engagementRate: 0,
            weightedEngagementScore: 0,
            trendingScore: 0,
            recencyMultiplier
        };
    }

    // Basic engagement rate
    const engagementRate =
        ((likes + comments) / views) * 100;

    // Weighted engagement score
    const weightedEngagementScore =
        (
            (likes * LIKE_WEIGHT) +
            (comments * COMMENT_WEIGHT)
        ) / views * 100;

    //Score after factoring in date
    const trendingScore =
        weightedEngagementScore * recencyMultiplier;

    return {
        engagementRate,
        weightedEngagementScore,
        trendingScore: 0,
        recencyMultiplier
    };
}

/**
 * Finds the Median amount views in a given list of videos
 */
export function calculateMedianViews(
    videos: EngagementInput[]
): number {
    if (videos.length === 0) {
        return 0;
    }

    const sortedViews = videos
        .map(video => video.views)
        .sort((a, b) => a - b);

    const middle = Math.floor(sortedViews.length / 2);

    // Even number of videos
    if (sortedViews.length % 2 === 0) {
        return (
            sortedViews[middle - 1] +
            sortedViews[middle]
        ) / 2;
    }

    // Odd number of videos
    return sortedViews[middle];
}

/**
 * Filters a list of videos to discard any videos with a relative low view count
 */
export function filterEligibleVideos<T extends EngagementInput>(
    videos: T[]
): T[] {
    const medianViews = calculateMedianViews(videos);

    const minViews = Math.max(
        ABSOLUTE_MIN_VIEWS,
        medianViews * VIEW_THRESHOLD_FACTOR
    );

    return videos.filter(
        video => video.views >= minViews
    );
}

/**
 * Main function that pieces all the other functions together.
 * This takes a list of videos then filters out the videos with
 * too low of view count to then calculate the engagement rate.
 */
export function analyzeVideos<T extends EngagementInput>(
    videos: T[],
    now :number = Date.now()
) {
    const recentVideos = filterRecentVideos(videos, now)
    const eligibleVideos = filterEligibleVideos(recentVideos);

    const analyzedVideos = eligibleVideos
        .map(video => ({
            ...video,
            ...calculateEngagement(video, now)
        }));

    return rankVideos(analyzedVideos);
}

/**
 * Calculates the videos age in days
 */
export function calculateVideoAge(
    publishedOn: Date,
    now: number = Date.now()
): number {
    const publishedTime = publishedOn.getTime();

    // Handle invalid or future dates
    if (!Number.isFinite(publishedTime) || publishedTime > now) {
        return Infinity;
    }

    return (now - publishedTime) / MS_PER_DAY;
}

/**
 * Calculates the multiplier for the exponetial decay as a video ages
 */
export function calculateRecencyMultiplier(
    ageInDays: number
): number {
    return Math.pow(0.5, ageInDays / HALF_LIFE_DAYS);
}

/**
 * Filters out all videos from the list that are older than the constant
 * MAX_VIDEO_AGE_DAYS.
 */
export function filterRecentVideos<T extends EngagementInput>(
    videos: T[],
    now: number = Date.now()
): T[] {
    return videos.filter(video =>
        calculateVideoAge(video.publishedOn, now)
            <= MAX_VIDEO_AGE_DAYS
    );
}

/**
 * Function that sorts then assigns a value to each video based on how it ranks
 */
export function rankVideos<T extends EngagementResult>(
    videos: T[]
): (T & { relativeRank: number })[] {
    return [...videos]
        .sort((a, b) => b.trendingScore - a.trendingScore)
        .map((video, index) => ({
            ...video,
            relativeRank: index + 1
        }));
}